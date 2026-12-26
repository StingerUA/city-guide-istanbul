import {z} from 'zod';
import {env} from 'cloudflare:workers';
import {jsonBody,enforceLimit} from '@/lib/http-security';
import {AppError,profile,venue,canEdit,checkVenueMedia,boundedBody,seed,state,handleError,sameOrigin,contentSettings} from '@/lib/server';
import {list,insert,insertIgnore,patch,remove,dataRequest,DataError} from '@/lib/supabase/data';
import {venueInput,bookingInput,image} from '@/lib/validation';
import {notify} from '@/lib/notify';
import {provinceOf,provinceBySlug,enabledCategories,cityOpen,subcategoryEnabled} from '@/lib/content-config';
import {subcategories as defaultSubcategories} from '@/lib/catalog-design';
import {isAdminEmail} from '@/lib/access-policy';
import {saveHotel,setMenuPublic} from '@/lib/hotels-server';
import {saveTariff} from '@/lib/taxi-server';
import {tariffInput} from '@/lib/taxi-input';
import {bannerInput} from '@/lib/banner-input';
import {deleteBanner,saveBanner,setBannerStatus} from '@/lib/banners-server';
import {categories,languageOptions,istanbulDate,venueLocations,type Venue,type Booking,type Review,type Profile} from '@/lib/model';
export const dynamic='force-dynamic';

function failConflict(rows:unknown[]){if(!rows.length)throw new AppError('conflict',409)}
function sameBooking(b:Booking,p:z.infer<typeof bookingInput>){
 const keys=['venueId','name','phone','date','time','guests','payment','note'] as const;
 return keys.every(key=>b[key]===p[key])&&((b.locationId||'main')===(p.locationId||'main'))&&b.endDate===(b.endDate===b.date?p.date:p.endDate);
}
export async function POST(req:Request){try{
 sameOrigin(req);
 const u=await profile();
 await enforceLimit(env.USER_WRITE_RATE_LIMITER,u.id);
 const input=z.object({
  action:z.enum(['saveVenue','favorite','book','bookingStatus','review','profile','feedback','venueStatus','userRole','moderateReview','reviewReply','feedbackStatus','partnerRequest','partnerDecision','saveCity','saveCategory','categoryOrder','saveSubcategory','subcategoryOrder','notificationsSeen','notificationPrefs','announce','deleteAnnouncement','saveHotel','menuAccess','saveTaxi','saveBanner','bannerStatus','deleteBanner']),
  surface:z.enum(['admin','partner','tourist']).optional(),data:z.unknown()
 }).parse(await jsonBody(req,400000));
 await seed();const now=new Date().toISOString();let result:unknown=null;
 // Visitors may use the partner site only to send their partner application.
 if(input.surface==='admin'&&u.role!=='admin'||input.surface==='partner'&&u.role==='tourist'&&input.action!=='partnerRequest')throw new AppError('forbidden',403);

 if(input.action==='saveVenue'){
  if(u.role==='tourist')throw new AppError('forbidden',403);
  const p=venueInput.parse(input.data);
  const old=p.id?await venue(p.id):null;
  if(old&&!canEdit(u,old))throw new AppError('forbidden',403);
  // Every place belongs to one of the 81 provinces; partners may use only enabled categories and open cities.
  const province=provinceOf(p.city);
  if(!province)throw new AppError('unknown_city');
  if(u.role!=='admin'){
   const settings=await contentSettings();
   if(!enabledCategories(settings.categories).includes(p.category))throw new AppError('unavailable');
   if(!subcategoryEnabled(p.category,p.subcategory,settings.subcategories))throw new AppError('unavailable');
   if(settings.cities.find(c=>c.slug===province.slug)?.status==='hidden')throw new AppError('unavailable');
  }
  await checkVenueMedia(u,p);
  const status=u.role==='admin'?p.status:p.status==='published'?'pending':p.status;
  // Admins record the source and check date; a partner's own edit is the business confirming its details today.
  const source=u.role==='admin'?p.source||old?.source:{kind:'partner' as const,name:old?.source?.kind==='partner'?old.source.name:'',url:p.website||''};
  const checkedAt=u.role==='admin'?(p.checkedAt??old?.checkedAt??''):now.slice(0,10);
  // The table menu stays on while a later edit of an approved card waits for review (lib/hotels-server.ts).
  const approvedAt=status==='published'?now:old?.approvedAt||(old?.status==='published'?now:'');
  const v:Venue={...p,city:province.name,id:old?.id||crypto.randomUUID(),ownerId:old?.ownerId||u.id,
   isDemo:old?.isDemo||false,version:(old?.version||0)+1,status,updatedAt:now,updatedBy:u.id,
   ...(source?{source}:{}),checkedAt,...(approvedAt?{approvedAt}:{}),...(old?.guide?{guide:old.guide}:{})};
  const row={owner_id:v.ownerId,status:v.status,city:v.city,category:v.category,
   is_demo:v.isDemo,version:v.version,payload:v,updated_at:now};
  if(old){
   if(p.version!==old.version)throw new AppError('conflict',409);
   failConflict(await patch('cg_venues',{id:'eq.'+v.id,version:'eq.'+old.version},row));
  }else await insert('cg_venues',[{id:v.id,...row}]);
  result={id:v.id};

 }else if(input.action==='favorite'){
  const p=z.object({id:z.string().max(100),value:z.boolean()}).parse(input.data);
  if(p.value){
   const v=await venue(p.id);const settings=await contentSettings();
   if(!enabledCategories(settings.categories).includes(v.category)||!cityOpen(v.city,settings.cities)||
     !subcategoryEnabled(v.category,v.subcategory,settings.subcategories))throw new AppError('unavailable');
   if(v.status!=='published'&&!canEdit(u,v))throw new AppError('forbidden',403);
   await insertIgnore('cg_favorites',[{user_id:u.id,venue_id:p.id}],'user_id,venue_id');
  }else await remove('cg_favorites',{user_id:'eq.'+u.id,venue_id:'eq.'+p.id});

 }else if(input.action==='book'){
  const p=bookingInput.parse(input.data);
  const previous=()=>list<{user_id:string;payload:Booking}>('cg_bookings',{id:'eq.'+p.id});
  const retry=async(row:{user_id:string;payload:Booking})=>{
   if(row.user_id!==u.id)throw new AppError('forbidden',403);
   if(!sameBooking(row.payload,p))throw new AppError('idempotency_conflict',409);
   return Response.json({state:await state(input.surface),result:{id:p.id}},{headers:{'Cache-Control':'no-store'}});
  };
  const existing=await previous();if(existing.length)return await retry(existing[0]);
  const v=await venue(p.venueId);
  const settings=await contentSettings();
  if(!enabledCategories(settings.categories).includes(v.category)||!cityOpen(v.city,settings.cities)||
     !subcategoryEnabled(v.category,v.subcategory,settings.subcategories)||
     v.status!=='published'||v.bookingType==='none'||!v.open||!v.close)throw new AppError('unavailable');
  const start=new Date(p.date+'T00:00:00Z');
  if(isNaN(start.getTime())||start.toISOString().slice(0,10)!==p.date||
     p.date<istanbulDate()||start.getTime()>Date.now()+366*86400000)throw new AppError('invalid_date');
  const period=v.bookingType==='rental'||v.bookingType==='stay';
  const end=period?p.endDate:p.date;
  if(period&&(!/^\d{4}-\d{2}-\d{2}$/.test(end)||end<=p.date||
    new Date(end+'T00:00:00Z').toISOString().slice(0,10)!==end))throw new AppError('invalid_date');
  if(!period&&(v.open<v.close?(p.time<v.open||p.time>=v.close):
    (v.open>v.close&&p.time<v.open&&p.time>=v.close)))throw new AppError('outside_hours');
  if(new Date(p.date+'T'+p.time+':00+03:00').getTime()<Date.now())throw new AppError('invalid_date');
  const points=venueLocations(v);
  const selectedPoint=points.find(point=>point.id===(p.locationId||points[0].id));
  if(!selectedPoint)throw new AppError('invalid_location',400);
  const days=period?(Date.parse(end)-start.getTime())/86400000:1;
  if(days>90)throw new AppError('invalid_date');
  const total=Math.round(v.price*(period?days:v.bookingType==='ticket'?p.guests:1)*(1-v.discount/100)*100)/100;
  const b:Booking={...p,locationId:selectedPoint.id,locationLabel:selectedPoint.label,endDate:end,venueName:v.name,userId:u.id,status:'pending',
   total,currency:v.currency,isDemo:true,createdAt:now};
  const output=await dataRequest<{id:string;duplicate:boolean}>('/rest/v1/rpc/cg_book_atomic',
    'POST',{}, {p_booking:b,p_user_id:u.id,p_expected_version:v.version});
  if(output.duplicate){const r=await previous();if(r.length)return await retry(r[0]);}
  result={id:output.id};

 }else if(input.action==='bookingStatus'){
  const p=z.object({id:z.string().uuid(),status:z.enum(['confirmed','cancelled','completed'])}).parse(input.data);
  const rows=await list<{payload:Booking;status:string}>('cg_bookings',{id:'eq.'+p.id});
  if(!rows.length)throw new AppError('not_found',404);
  const b=rows[0].payload;const v=await venue(b.venueId);
  if(!canEdit(u,v)&&!(b.userId===u.id&&p.status==='cancelled'))throw new AppError('forbidden',403);
  if(!({pending:['confirmed','cancelled'],confirmed:['completed','cancelled'],completed:[],cancelled:[]} as Record<string,string[]>)[rows[0].status]?.includes(p.status))throw new AppError('invalid_transition',409);
  failConflict(await patch('cg_bookings',{id:'eq.'+p.id,status:'eq.'+rows[0].status},
    {status:p.status,payload:{...b,status:p.status}}));
  if(b.userId&&b.userId!==u.id)await notify(b.userId,'booking',{event:'booking_'+p.status,bookingId:b.id,venueId:b.venueId,venueName:b.venueName||v.name,date:b.date,time:b.time});

 }else if(input.action==='review'){
  const p=z.object({bookingId:z.string().uuid(),rating:z.number().int().min(1).max(5),
    text:z.string().trim().min(3).max(2000)}).parse(input.data);
  const rows=await list<{payload:Booking}>('cg_bookings',
    {id:'eq.'+p.bookingId,user_id:'eq.'+u.id,status:'eq.completed'});
  if(!rows.length)throw new AppError('visit_required');
  const b=rows[0].payload;
  const existing=await list('cg_reviews',{booking_id:'eq.'+p.bookingId},'id');
  if(existing.length)throw new AppError('already_reviewed');
  const r:Review={id:crypto.randomUUID(),venueId:b.venueId,bookingId:b.id,userId:u.id,
   author:u.name,rating:p.rating,text:p.text,createdAt:now,isDemo:b.isDemo};
  try{await insert('cg_reviews',[{id:r.id,user_id:u.id,venue_id:r.venueId,
    booking_id:b.id,payload:r,created_at:now}])}
  catch(e){if(e instanceof DataError&&e.status===409)throw new AppError('already_reviewed');throw e}

 }else if(input.action==='profile'){
  const p=z.object({name:z.string().trim().min(2).max(150),phone:z.string().max(40),
   language:z.enum(['ru','tr','en','de','fr','es','it','pt','ar','zh','ja','ko']),homeAddress:z.string().max(500)}).parse(input.data);
  failConflict(await patch('cg_users',{id:'eq.'+u.id},{payload:{...u,...p}}));

 }else if(input.action==='feedback'){
  const p=z.object({kind:z.enum(['app','help']),rating:z.number().int().min(0).max(5),
   text:z.string().trim().min(3).max(2000)}).parse(input.data);
  if(p.kind==='app'&&p.rating===0)throw new AppError('invalid_input');
  await insert('cg_feedback',[{id:crypto.randomUUID(),user_id:u.id,kind:p.kind,payload:p,created_at:now}]);

 }else if(input.action==='venueStatus'){
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const p=z.object({id:z.string().max(100),status:z.enum(['draft','pending','published','archived']),
   version:z.number().int().min(1)}).parse(input.data);
  const v=await venue(p.id);if(v.version!==p.version)throw new AppError('conflict',409);
  const updated={...v,status:p.status,version:v.version+1,updatedAt:now,updatedBy:u.id,
   // Taking a card offline also switches its table menu off until the next approval.
   approvedAt:p.status==='published'?now:p.status==='pending'?v.approvedAt:undefined};
  failConflict(await patch('cg_venues',{id:'eq.'+p.id,version:'eq.'+p.version},
   {status:p.status,version:updated.version,payload:updated,updated_at:now}));

 }else if(input.action==='userRole'){
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const p=z.object({id:z.string().uuid(),role:z.enum(['partner','tourist']),
   expectedRole:z.enum(['partner','tourist'])}).parse(input.data);
  if(p.id===u.id)throw new AppError('owner_locked',409);
  const rows=await list<{email:string;role:'partner'|'tourist';payload:Profile}>('cg_users',{id:'eq.'+p.id});
  if(!rows.length)throw new AppError('not_found',404);
  if(isAdminEmail(rows[0].email))throw new AppError('owner_locked',409);
  if(rows[0].role!==p.expectedRole)throw new AppError('conflict',409);
  failConflict(await patch('cg_users',{id:'eq.'+p.id,role:'eq.'+p.expectedRole},
    {role:p.role,payload:{...rows[0].payload,role:p.role}}));

 }else if(input.action==='moderateReview'||input.action==='reviewReply'){
  const p=z.object({id:z.string().uuid(),version:z.number().int().min(1),
   status:z.enum(['published','hidden']).optional(),reply:z.string().trim().max(2000).optional()}).parse(input.data);
  const rows=await list<{payload:Review;status:'published'|'hidden';version:number}>('cg_reviews',{id:'eq.'+p.id});
  if(!rows.length)throw new AppError('not_found',404);
  const r=rows[0];
  if(input.action==='moderateReview'&&u.role!=='admin'||
     input.action==='reviewReply'&&!canEdit(u,await venue(r.payload.venueId)))throw new AppError('forbidden',403);
  if(r.version!==p.version)throw new AppError('conflict',409);
  const status=input.action==='moderateReview'?(p.status||r.status):r.status;
  failConflict(await patch('cg_reviews',{id:'eq.'+p.id,version:'eq.'+p.version},
    {status,version:r.version+1,payload:{...r.payload,
      ...(p.reply!==undefined?{reply:p.reply}:{}),status,version:r.version+1}}));
  const author=r.payload.userId;
  if(author&&author!==u.id){
   const place=await venue(r.payload.venueId).catch(()=>null);
   const about={venueId:r.payload.venueId,venueName:place?.name||''};
   if(p.reply&&p.reply!==(r.payload.reply||''))await notify(author,'review',{...about,event:'review_reply',text:p.reply.slice(0,280)});
   if(status==='hidden'&&r.status!=='hidden')await notify(author,'review',{...about,event:'review_hidden'});
  }

 }else if(input.action==='feedbackStatus'){
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const p=z.object({id:z.string().uuid(),version:z.number().int().min(1),
   status:z.enum(['open','in_progress','resolved']),reply:z.string().trim().max(2000)}).parse(input.data);
  const rows=await list<{payload:object;version:number;user_id:string;status:string}>('cg_feedback',{id:'eq.'+p.id});
  if(!rows.length)throw new AppError('not_found',404);
  if(rows[0].version!==p.version)throw new AppError('conflict',409);
  failConflict(await patch('cg_feedback',{id:'eq.'+p.id,version:'eq.'+p.version},
    {status:p.status,version:p.version+1,
      payload:{...rows[0].payload,reply:p.reply,updatedAt:now}}));
  const ticket=rows[0] as {payload:{reply?:string};user_id:string;status:string};
  if(ticket.user_id&&ticket.user_id!==u.id){
   if(p.reply&&p.reply!==(ticket.payload.reply||''))await notify(ticket.user_id,'support',{event:'support_reply',text:p.reply.slice(0,280)});
   else if(p.status==='resolved'&&ticket.status!=='resolved')await notify(ticket.user_id,'support',{event:'support_resolved'});
  }

 }else if(input.action==='partnerRequest'){
  // Business owners apply once; a pending or rejected request can be edited and sent again.
  if(u.role!=='tourist')throw new AppError('conflict',409);
  const p=z.object({
   businessName:z.string().trim().min(2).max(120),category:z.enum(categories),
   district:z.string().trim().min(2).max(80),phone:z.string().trim().min(5).max(40).regex(/^[+0-9 ()-]+$/),
   website:z.string().trim().max(200).refine(v=>v===''||/^https:\/\/[^\s]+$/.test(v)),note:z.string().trim().max(1000),
   version:z.number().int().min(1).optional()}).parse(input.data);
  const payload={businessName:p.businessName,category:p.category,district:p.district,phone:p.phone,website:p.website,note:p.note};
  const rows=await list<{status:string;version:number}>('cg_partner_requests',{user_id:'eq.'+u.id});
  if(!rows.length){
   await insertIgnore('cg_partner_requests',[{user_id:u.id,status:'pending',version:1,payload,created_at:now,updated_at:now}],'user_id');
  }else{
   const r=rows[0];
   if(r.status==='approved')throw new AppError('conflict',409);
   if(p.version!==undefined&&p.version!==r.version)throw new AppError('conflict',409);
   failConflict(await patch('cg_partner_requests',{user_id:'eq.'+u.id,version:'eq.'+r.version},
     {status:'pending',version:r.version+1,payload,updated_at:now}));
  }

 }else if(input.action==='partnerDecision'){
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const p=z.object({userId:z.string().uuid(),decision:z.enum(['approve','reject']),
   note:z.string().trim().max(500),version:z.number().int().min(1)}).parse(input.data);
  const rows=await list<{status:string;version:number;payload:object}>('cg_partner_requests',{user_id:'eq.'+p.userId});
  if(!rows.length)throw new AppError('not_found',404);
  const r=rows[0];
  if(r.version!==p.version||r.status!=='pending')throw new AppError('conflict',409);
  if(p.decision==='approve'){
   const people=await list<{email:string;role:'partner'|'tourist';payload:Profile}>('cg_users',{id:'eq.'+p.userId});
   if(!people.length)throw new AppError('not_found',404);
   if(isAdminEmail(people[0].email))throw new AppError('owner_locked',409);
   if(people[0].role!=='partner')
    failConflict(await patch('cg_users',{id:'eq.'+p.userId,role:'eq.'+people[0].role},
      {role:'partner',payload:{...people[0].payload,role:'partner'}}));
  }
  failConflict(await patch('cg_partner_requests',{user_id:'eq.'+p.userId,version:'eq.'+r.version},
    {status:p.decision==='approve'?'approved':'rejected',version:r.version+1,
     payload:{...r.payload,decisionNote:p.note},updated_at:now}));
  await notify(p.userId,'partner',{event:p.decision==='approve'?'partner_approved':'partner_rejected',text:p.note.slice(0,280)});

 }else if(input.action==='notificationsSeen'){
  // Opening the bell marks everything up to now as read.
  failConflict(await patch('cg_users',{id:'eq.'+u.id},{payload:{...u,notificationsSeenAt:now}}));

 }else if(input.action==='notificationPrefs'){
  const p=z.object({booking:z.boolean(),support:z.boolean(),review:z.boolean(),news:z.boolean()}).parse(input.data);
  failConflict(await patch('cg_users',{id:'eq.'+u.id},{payload:{...u,notifyPrefs:p}}));

 }else if(input.action==='saveBanner'||input.action==='bannerStatus'||input.action==='deleteBanner'){
  if(u.role==='tourist')throw new AppError('forbidden',403);
  const who={id:u.id,admin:u.role==='admin'&&input.surface!=='partner'};
  if(input.action==='saveBanner'){
   const b=bannerInput.parse(input.data),v=await venue(b.venueId);
   if(!who.admin&&v.ownerId!==u.id)throw new AppError('forbidden',403);
   if(v.status!=='published'||v.isDemo)throw new AppError('unavailable');
   if(b.image!==v.image)await checkVenueMedia(u,{image:b.image,gallery:[],services:[]});
   result=await saveBanner(b,who,v.ownerId,now);
  }else if(input.action==='bannerStatus'){
   const p=z.object({id:z.string().uuid(),version:z.number().int().min(1),status:z.enum(['published','rejected','archived'])}).parse(input.data);
   await setBannerStatus(p.id,p.version,p.status,who,now);
  }else await deleteBanner(z.object({id:z.string().uuid()}).parse(input.data).id,who);

 }else if(input.action==='announce'){
  // An announcement reaches everyone who keeps "News and announcements" on.
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const texts=(max:number)=>z.object(Object.fromEntries(languageOptions.map(o=>[o.value,z.string().trim().max(max).optional()])));
  const p=z.object({title:texts(120),body:texts(1000)}).parse(input.data);
  const clean=(t:Record<string,string|undefined>)=>Object.fromEntries(Object.entries(t).filter(([,v])=>v));
  const title=clean(p.title),body=clean(p.body);
  if(!title.tr&&!title.en)throw new AppError('invalid_input');
  await insert('cg_notifications',[{id:crypto.randomUUID(),user_id:null,kind:'news',payload:{event:'news',title,body},created_at:now,created_by:u.id}]);

 }else if(input.action==='deleteAnnouncement'){
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const p=z.object({id:z.string().uuid()}).parse(input.data);
  await remove('cg_notifications',{id:'eq.'+p.id,user_id:'is.null'});

 }else if(input.action==='saveCity'){
  // One of the 81 provinces: who sees it, where its map opens, cover photo, description and an internal note.
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const texts=z.object(Object.fromEntries(languageOptions.map(o=>[o.value,z.string().trim().max(2000).optional()])));
  const p=z.object({slug:z.string().max(40),status:z.enum(['active','soon','hidden']),version:z.number().int().min(0),
   lat:z.number().min(35).max(43),lng:z.number().min(25).max(45.5),image,description:texts,note:z.string().trim().max(1000)}).parse(input.data);
  if(!provinceBySlug(p.slug))throw new AppError('unknown_city');
  const row={status:p.status,version:p.version+1,payload:{lat:p.lat,lng:p.lng,image:p.image,description:p.description,note:p.note},updated_at:now,updated_by:u.id};
  const rows=await list<{version:number}>('cg_cities',{slug:'eq.'+p.slug},'version');
  if(rows.length){
   if(rows[0].version!==p.version)throw new AppError('conflict',409);
   failConflict(await patch('cg_cities',{slug:'eq.'+p.slug,version:'eq.'+p.version},row));
  }else{
   if(p.version!==0)throw new AppError('conflict',409);
   await insert('cg_cities',[{slug:p.slug,...row}]);
  }

 }else if(input.action==='saveCategory'){
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const labels=z.object(Object.fromEntries(languageOptions.map(o=>[o.value,z.string().trim().max(60).optional()])));
  const p=z.object({key:z.enum(categories),enabled:z.boolean(),version:z.number().int().min(0),labels,image}).parse(input.data);
  const rows=await list<{version:number;position:number}>('cg_categories',{key:'eq.'+p.key},'version,position');
  const row={enabled:p.enabled,version:p.version+1,payload:{labels:p.labels,image:p.image},updated_at:now,updated_by:u.id};
  if(rows.length){
   if(rows[0].version!==p.version)throw new AppError('conflict',409);
   failConflict(await patch('cg_categories',{key:'eq.'+p.key,version:'eq.'+p.version},row));
  }else{
   if(p.version!==0)throw new AppError('conflict',409);
   await insert('cg_categories',[{key:p.key,position:categories.indexOf(p.key),...row}]);
  }

 }else if(input.action==='saveSubcategory'){
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const labels=z.object(Object.fromEntries(languageOptions.map(o=>[o.value,z.string().trim().max(60).optional()])));
  const p=z.object({id:z.string().trim().min(1).max(60),category:z.enum(categories),enabled:z.boolean(),
   version:z.number().int().min(0),labels,icon:image}).parse(input.data);
  const items=defaultSubcategories[p.category]||[];
  const index=items.findIndex(item=>item.id===p.id);
  if(index<0)throw new AppError('invalid_input');
  const rows=await list<{version:number}>('cg_subcategories',{id:'eq.'+p.id,category:'eq.'+p.category},'version');
  const row={enabled:p.enabled,version:p.version+1,payload:{labels:p.labels,icon:p.icon},updated_at:now,updated_by:u.id};
  if(rows.length){
   if(rows[0].version!==p.version)throw new AppError('conflict',409);
   failConflict(await patch('cg_subcategories',{id:'eq.'+p.id,category:'eq.'+p.category,version:'eq.'+p.version},row));
  }else{
   if(p.version!==0)throw new AppError('conflict',409);
   await insert('cg_subcategories',[{id:p.id,category:p.category,position:index,...row}]);
  }

 }else if(input.action==='subcategoryOrder'){
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const p=z.object({category:z.enum(categories),keys:z.array(z.string().trim().min(1).max(60))}).parse(input.data);
  const items=defaultSubcategories[p.category]||[];
  const expected=items.map(item=>item.id);
  if(p.keys.length!==expected.length||new Set(p.keys).size!==expected.length||
    expected.some(id=>!p.keys.includes(id)))throw new AppError('invalid_input');
  const rows=await list<{id:string;position:number;version:number;enabled:boolean;payload:{labels?:Record<string,string>;icon?:string}}>(
   'cg_subcategories',{category:'eq.'+p.category},'id,position,version,enabled,payload');
  const stored=new Set(rows.map(r=>r.id));
  const defaults=(await contentSettings()).subcategories;
  const missing=p.keys.filter(id=>!stored.has(id)).map(id=>{
   const d=defaults.find(item=>item.category===p.category&&item.id===id)!;
   return {id,category:p.category,enabled:d.enabled,position:p.keys.indexOf(id),version:1,
    payload:{labels:d.labels,icon:d.icon},updated_at:now,updated_by:u.id};
  });
  if(missing.length)await insertIgnore('cg_subcategories',missing,'category,id');
  for(const id of p.keys.filter(id=>stored.has(id)))
   await patch('cg_subcategories',{id:'eq.'+id,category:'eq.'+p.category},
    {position:p.keys.indexOf(id),updated_at:now,updated_by:u.id});

 }else if(input.action==='categoryOrder'){
  // The complete category list in its new order (positions only; names and switches are untouched).
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const p=z.object({keys:z.array(z.enum(categories)).length(categories.length)}).parse(input.data);
  if(new Set(p.keys).size!==categories.length)throw new AppError('invalid_input');
  const rows=await list<{key:string}>('cg_categories',{},'key');
  const stored=new Set(rows.map(r=>r.key));
  const defaults=(await contentSettings()).categories;
  const missing=p.keys.filter(k=>!stored.has(k)).map(k=>{const d=defaults.find(c=>c.key===k)!;
   return {key:k,enabled:d.enabled,position:p.keys.indexOf(k),version:1,payload:{labels:{},image:''},updated_at:now,updated_by:u.id}});
  if(missing.length)await insertIgnore('cg_categories',missing,'key');
  for(const key of p.keys.filter(k=>stored.has(k)))
   await patch('cg_categories',{key:'eq.'+key},{position:p.keys.indexOf(key),updated_at:now,updated_by:u.id});

 }else if(input.action==='saveHotel'){
  // A hotel for the QR code at its reception. It is not a catalogue place.
  if(u.role!=='admin')throw new AppError('forbidden',403);
  const p=z.object({id:z.string().uuid().optional(),version:z.number().int().min(0),active:z.boolean(),
   name:z.string().trim().min(2).max(120),address:z.string().trim().min(5).max(300),district:z.string().trim().max(80),
   lat:z.number().min(35).max(43),lng:z.number().min(25).max(45.5),
   phone:z.string().trim().max(40).regex(/^[+0-9 ()-]*$/),note:z.string().trim().max(500)}).parse(input.data);
  result=await saveHotel(p,u.id,now);

 }else if(input.action==='menuAccess'){
  // Whether the QR code on a restaurant table opens the menu without an account.
  if(u.role!=='admin')throw new AppError('forbidden',403);
  await setMenuPublic(z.object({open:z.boolean()}).parse(input.data).open);

 }else if(input.action==='saveTaxi'){
  // The official taxi tariff and the tolls behind the price estimate.
  if(u.role!=='admin')throw new AppError('forbidden',403);
  await saveTariff(tariffInput.parse(input.data));

 }else throw new AppError('invalid_action');
 if(['userRole','venueStatus','moderateReview','feedbackStatus','bookingStatus','saveVenue','partnerDecision','saveCity','saveCategory','categoryOrder','saveSubcategory','subcategoryOrder','announce','deleteAnnouncement','saveHotel','menuAccess','saveTaxi'].includes(input.action))
   console.info(JSON.stringify({event:'security_action',action:input.action,actorId:u.id}));
 return Response.json({state:await state(input.surface),result},{headers:{'Cache-Control':'no-store'}});
}catch(e){if(e instanceof z.ZodError||e instanceof SyntaxError||e instanceof RangeError)
 return Response.json({error:'invalid_input'},{status:400});return handleError(e)}}
