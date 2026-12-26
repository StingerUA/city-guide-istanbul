import {getSupabaseUser} from '@/lib/supabase/auth';
import {list,insertIgnore,DataError} from '@/lib/supabase/data';
import {accountRole} from './access-policy';
import {demoVenues,isLang,type Venue,type Profile,type AppState,type Surface,type Feedback,type Review,type Booking,type PartnerRequest} from './model';
import {AppError} from './errors';
import {guideAnchorRows,GUIDE_SEED_KEY} from './guide-anchors';
import {notificationsFor,announcementList} from './notify';
import {reviewPhoto} from './reviews-server';
import {bannerImage,liveBanners,managedBanners} from './banners-server';
import {hotelList,menuIsPublic} from './hotels-server';
import {cityConfigs,categoryConfigs,subcategoryConfigs,subcategoryEnabled,enabledCategories,cityOpen,type CityRow,type CategoryRow,type SubcategoryRow} from './content-config';
export {AppError} from './errors';
export {boundedBody,sameOrigin} from './http-security';

/** Normalize legacy guide rows to the focused history and museum taxonomy without changing IDs or user data. */
const curatedSubcategoryById:Record<string,{category:Venue['category'];subcategory:string}>={
 'g-sultanahmet-meydani':{category:'history',subcategory:'historical-areas'},
 'g-fener-balat':{category:'history',subcategory:'historical-areas'},
 'g-yerebatan-sarnici':{category:'history',subcategory:'monuments-fortresses'},
 'g-galata-kulesi':{category:'history',subcategory:'monuments-fortresses'},
 'g-rumeli-hisari':{category:'history',subcategory:'monuments-fortresses'},
 'g-kiz-kulesi':{category:'history',subcategory:'monuments-fortresses'},
 'g-theodosius-surlari':{category:'history',subcategory:'monuments-fortresses'},
 'g-bozdogan-kemeri':{category:'history',subcategory:'monuments-fortresses'},
 'g-aya-irini':{category:'history',subcategory:'monuments-fortresses'},
 'g-cemberlitas':{category:'history',subcategory:'monuments-fortresses'},
 'g-sirkeci-gari':{category:'history',subcategory:'monuments-fortresses'},
 'g-topkapi-sarayi':{category:'museum',subcategory:'palaces-pavilions'},
 'g-dolmabahce-sarayi':{category:'museum',subcategory:'palaces-pavilions'},
 'g-beylerbeyi-sarayi':{category:'museum',subcategory:'palaces-pavilions'},
 'yildiz-palace':{category:'museum',subcategory:'palaces-pavilions'},
 'ihlamur-pavilions':{category:'museum',subcategory:'palaces-pavilions'},
 'beykoz-mecidiye-pavilion':{category:'museum',subcategory:'palaces-pavilions'},
 'tekfur-palace-museum':{category:'museum',subcategory:'palaces-pavilions'},
 'g-arkeoloji-muzeleri':{category:'museum',subcategory:'history-archaeology'},
 'g-turk-islam-eserleri':{category:'museum',subcategory:'history-archaeology'},
 'g-mozaik-muzesi':{category:'museum',subcategory:'history-archaeology'},
 'g-panorama-1453':{category:'museum',subcategory:'history-archaeology'},
 'sadberk-hanim-museum':{category:'museum',subcategory:'history-archaeology'},
 'galata-mevlevi-house-museum':{category:'museum',subcategory:'history-archaeology'},
 'ottoman-bank-museum-salt-galata':{category:'museum',subcategory:'history-archaeology'},
 'g-pera-muzesi':{category:'museum',subcategory:'art-modern'},
 'g-istanbul-modern':{category:'museum',subcategory:'art-modern'},
 'g-sakip-sabanci-muzesi':{category:'museum',subcategory:'art-modern'},
 'g-arter':{category:'museum',subcategory:'art-modern'},
 'national-palaces-painting-museum':{category:'museum',subcategory:'art-modern'},
 'is-bankasi-resim-heykel-muzesi':{category:'museum',subcategory:'art-modern'},
 'g-rahmi-koc-muzesi':{category:'museum',subcategory:'science-themed'},
 'g-islam-bilim-muzesi':{category:'museum',subcategory:'science-themed'},
 'g-deniz-muzesi':{category:'museum',subcategory:'science-themed'},
 'g-askeri-muze':{category:'museum',subcategory:'science-themed'},
 'g-masumiyet-muzesi':{category:'museum',subcategory:'science-themed'},
 'g-miniaturk':{category:'museum',subcategory:'science-themed'},
 'beykoz-glass-and-crystal-museum':{category:'museum',subcategory:'science-themed'},
 'g-cemberlitas-hamami':{category:'fun',subcategory:'hamam'},
 'g-cagaloglu-hamami':{category:'fun',subcategory:'hamam'},
 'g-suleymaniye-hamami':{category:'fun',subcategory:'hamam'},
 'g-kilic-ali-pasa-hamami':{category:'fun',subcategory:'hamam'},
 'g-ayasofya-hurrem-sultan-hamami':{category:'fun',subcategory:'hamam'},
 'g-galatasaray-hamami':{category:'fun',subcategory:'hamam'},
 'g-sanitas-spa-ciragan':{category:'fun',subcategory:'sauna'}
};
const historyAreaIds=new Set(['g-sultanahmet-meydani','g-fener-balat']);
const museumSubcategories:Record<string,string>={
 'g-arkeoloji-muzeleri':'history-archaeology','g-turk-islam-eserleri':'history-archaeology',
 'g-mozaik-muzesi':'history-archaeology','g-panorama-1453':'history-archaeology',
 'g-pera-muzesi':'art-modern','g-istanbul-modern':'art-modern',
 'g-sakip-sabanci-muzesi':'art-modern','g-arter':'art-modern',
 'g-rahmi-koc-muzesi':'science-themed','g-islam-bilim-muzesi':'science-themed',
 'g-deniz-muzesi':'science-themed','g-askeri-muze':'science-themed',
 'g-masumiyet-muzesi':'science-themed','g-miniaturk':'science-themed'
};
function normalizeLegacyVenue(v:Venue):Venue{
 const target=curatedSubcategoryById[v.id];
 if(target)return {...v,...target};
 if(v.category==='history'&&v.subcategory==='national-palaces')return {...v,category:'museum',subcategory:'palaces-pavilions'};
 if(v.category==='museum'&&v.subcategory==='national-palaces')return {...v,subcategory:'palaces-pavilions'};
 if(v.category==='history'&&v.subcategory==='historic')return {...v,subcategory:historyAreaIds.has(v.id)?'historical-areas':'monuments-fortresses'};
 if(v.category==='museum'&&v.subcategory==='museum')return {...v,subcategory:museumSubcategories[v.id]||'history-archaeology'};
 if(v.category==='beauty'&&(v.subcategory==='hamam'||v.subcategory==='sauna'))return {...v,category:'fun'};
 return v;
}

type JsonRow={payload:unknown;version?:number;status?:string;id?:string;user_id?:string;venue_id?:string;created_at?:string;kind?:string};
export async function actor(accessToken?:string){const u=await getSupabaseUser(accessToken);if(!u)throw new AppError('signin_required',401);return u}
export async function profile(accessToken?:string):Promise<Profile>{
 const user=await actor(accessToken);
 if(user.requiresMfa&&user.aal!=='aal2')throw new AppError('mfa_required',403);
 let rows=await list<{id:string;email:string;role:'partner'|'tourist';payload:Profile}>(
   'cg_users',{id:'eq.'+user.userId});
 if(!rows.length){
   const initial:Profile={id:user.userId,name:user.fullName||'City Guide',email:user.email,phone:'',language:'tr',homeAddress:'',role:'tourist'};
   await insertIgnore('cg_users',[{id:user.userId,email:user.email,role:'tourist',payload:initial}],'id');
   rows=await list('cg_users',{id:'eq.'+user.userId});
 }
 if(!rows.length)throw new AppError('storage_unavailable',503);
 const saved=rows[0];
 return {...saved.payload,id:user.userId,email:user.email,
   language:isLang(saved.payload.language)?saved.payload.language:'tr',
   role:accountRole(user.email,saved.role)};
}
export async function seed(){
 // On a fresh installation only; never overwrite content edited by staff.
 const existing=await list<{key:string}>('cg_meta',{key:'in.(seed_v1,'+GUIDE_SEED_KEY+')'},'key');
 const done=new Set(existing.map(row=>row.key));
 if(!done.has('seed_v1')){
  await insertIgnore('cg_venues',demoVenues.map(v=>({
    id:v.id,owner_id:v.ownerId,status:v.status,city:v.city,category:v.category,
    is_demo:true,version:1,payload:v,updated_at:v.updatedAt
  })),'id');
  await insertIgnore('cg_meta',[{key:'seed_v1',value:'done'}],'key');
 }
 // Curated guide places: one anchor row each (favourites, photos and coordinates added by admins).
 if(!done.has(GUIDE_SEED_KEY)){
  await insertIgnore('cg_venues',guideAnchorRows(),'id');
  await insertIgnore('cg_meta',[{key:GUIDE_SEED_KEY,value:'done'}],'key');
 }
}
export async function venue(id:string):Promise<Venue>{
 const rows=await list<{payload:Venue;version:number}>('cg_venues',{id:'eq.'+id});
 if(!rows.length)throw new AppError('not_found',404);
 return normalizeLegacyVenue({...rows[0].payload,version:rows[0].version});
}
export function canEdit(u:Profile,v:Venue){return u.role==='admin'||(u.role==='partner'&&v.ownerId===u.id)}
export async function linkedMedia(url:string,ownerId?:string){
 const rows=await list<{payload:Venue;status:string;owner_id:string}>('cg_venues',
  {or:'(status.eq.published,owner_id.eq.'+(ownerId||'00000000-0000-0000-0000-000000000000')+')'},
  'payload,status,owner_id');
 if(rows.some(({payload:v})=>
   v.image===url||v.gallery?.includes(url)||v.services?.some(s=>s.image===url)))return true;
 const optionalRows=<T,>(table:string)=>list<T>(table).catch(e=>{
  if(e instanceof DataError&&e.code==='missing_table')return [] as T[];
  throw e;
 });
 const [categoryRows,subcategoryRows]=await Promise.all([
  optionalRows<{payload:{image?:string}}>('cg_categories'),
  optionalRows<{payload:{icon?:string}}>('cg_subcategories')
 ]);
 return categoryRows.some(row=>row.payload?.image===url)||
  subcategoryRows.some(row=>row.payload?.icon===url)||await bannerImage(url)||await reviewPhoto(url);
}
export async function checkVenueMedia(u:Profile,v:{image:string;gallery:string[];services:{image:string}[]}){
 const refs=[...new Set([v.image,...v.gallery,...v.services.map(s=>s.image)].filter(s=>s.startsWith('/api/media/')))];
 if(!refs.length)return;
 // One Supabase request for all photos; large partner galleries must not trigger 60 sequential lookups.
 const prefix='/api/media/';
 const ids=refs.map(url=>url.slice(prefix.length));
 const rows=await list<{id:string;user_id:string}>('cg_uploads',{id:'in.('+ids.join(',')+')'},'id,user_id');
 const owners=new Map(rows.map(row=>[row.id,row.user_id]));
 for(const url of refs){
  const id=url.slice(prefix.length),owner=owners.get(id);
  if(!owner)throw new AppError('invalid_image');
  if(u.role!=='admin'&&owner!==u.id&&
     !await linkedMedia(url,u.role==='partner'?u.id:undefined))
    throw new AppError('forbidden',403);
 }
}
/** Cities (81 provinces) and categories as configured by admins; never-edited rows use the defaults. */
export async function contentSettings(){
 // Until each settings table exists, the built-in defaults apply; the app keeps working.
 const rows=<T,>(table:string)=>list<T>(table).catch(e=>{
  if(e instanceof DataError&&e.code==='missing_table'){console.error(JSON.stringify({event:'settings_unavailable',table}));return [] as T[]}
  throw e;
 });
 const [cityRows,categoryRows,subcategoryRows]=await Promise.all([
  rows<CityRow>('cg_cities'),rows<CategoryRow>('cg_categories'),rows<SubcategoryRow>('cg_subcategories')
 ]);
 return {cities:cityConfigs(cityRows),categories:categoryConfigs(categoryRows),subcategories:subcategoryConfigs(subcategoryRows)};
}
export async function state(surface?:Surface):Promise<AppState>{
 const u=await profile();await seed();
 if(surface==='admin'&&u.role!=='admin')throw new AppError('forbidden',403);
 // A signed-in visitor on the partner site sees only their own partner application, nothing else.
 const settings=await contentSettings();
 const categoryConfig=settings.categories.map(({updatedBy,...c})=>u.role==='admin'?{...c,updatedBy}:{...c,updatedBy:''});
 const subcategoryConfig=settings.subcategories.map(({updatedBy,...c})=>u.role==='admin'?{...c,updatedBy}:{...c,updatedBy:''});
 if(surface==='partner'&&u.role==='tourist')return {user:u,venues:[],bookings:[],favorites:[],reviews:[],feedback:[],categoryConfig,subcategoryConfig,
   partnerRequest:await partnerRequestOf(u.id),mode:'live',revision:new Date().toISOString()};
 const tourist=surface==='tourist'||u.role==='tourist';
 const admin=u.role==='admin'&&!tourist&&surface!=='partner';
 const partner=!tourist&&!admin;
 // Travellers also receive the ids of curated guide places an admin has taken offline, so the app can hide them.
 const vr=await list<{payload:Venue;version:number;status:Venue['status']}>('cg_venues',
   tourist?{or:'(status.eq.published,owner_id.eq.city-guide)'}:admin?{}:{or:'(status.eq.published,owner_id.eq.'+u.id+')'});
 const allVenues=vr.map(x=>normalizeLegacyVenue({...x.payload,status:x.status||x.payload.status,version:x.version} as Venue));
 const enabled=new Set<string>(enabledCategories(settings.categories));
 const open=(v:Venue)=>v.status==='published'&&enabled.has(v.category)&&cityOpen(v.city,settings.cities)&&
  subcategoryEnabled(v.category,v.subcategory,settings.subcategories);
 const hiddenGuide=tourist?allVenues.filter(v=>v.ownerId==='city-guide'&&v.status!=='published').map(v=>v.id):[];
 // Admins manage everything; partners see their own records and what travellers can see; travellers see open places.
 // A menu in 12 languages is heavy: only the owner and admins get it with the card, others load it when they open it (/api/menu).
 const visible=allVenues.filter(v=>admin||(partner&&v.ownerId===u.id)||open(v)).map(v=>
   admin||v.isDemo||v.ownerId===u.id&&partner||!v.services?.length?v:{...v,services:[],menuSize:v.services.length});
 const cities=admin?settings.cities:settings.cities.filter(c=>tourist?c.status==='active':c.status!=='hidden')
   .map(({note,updatedBy,...c})=>({...c,note:'',updatedBy:''}));
 const owned=new Set(visible.filter(v=>v.ownerId===u.id).map(v=>v.id));
 const [br,fr,rr,tr,people]=await Promise.all([
   list<{payload:Booking}>('cg_bookings',
     admin?{}:tourist?{user_id:'eq.'+u.id}:{or:'(user_id.eq.'+u.id+
       (owned.size?',venue_id.in.('+[...owned].join(',')+')':'')+')'},
     'payload'),
   list<{venue_id:string}>('cg_favorites',{user_id:'eq.'+u.id},'venue_id'),
   list<{payload:Review;status:Review['status'];version:number;user_id:string;venue_id:string}>('cg_reviews',{},'payload,status,version,user_id,venue_id'),
   list<{payload:Feedback;id:string;user_id:string;kind:Feedback['kind'];status:Feedback['status'];version:number;created_at:string}>(
     'cg_feedback',admin?{}:{user_id:'eq.'+u.id}),
   admin?list<{id:string;email:string;role:'tourist'|'partner';payload:Profile}>('cg_users'):Promise.resolve([])
 ]);
 const publicVenues=new Set(allVenues.filter(v=>v.status==='published').map(v=>v.id));
 const reviews=rr.filter(r=>admin||r.user_id===u.id||partner&&owned.has(r.venue_id)||
    r.status==='published'&&publicVenues.has(r.venue_id)).map(r=>{
   const p={...r.payload,status:r.status,version:r.version};
   return admin||r.user_id===u.id||partner&&owned.has(r.venue_id)
     ?p:{...p,userId:'',bookingId:''};
 });
 const profiles=new Map(people.map(p=>[p.id,p.payload.name]));
 const feedback:Feedback[]=tr.map(t=>({...t.payload,id:t.id,userId:t.user_id,
   author:profiles.get(t.user_id)||u.name,kind:t.kind,status:t.status,
   version:t.version,createdAt:t.created_at,updatedAt:t.payload.updatedAt||t.created_at,
   reply:t.payload.reply||''}));
 const partnerRequests=admin?await allPartnerRequests(people):undefined;
 // Travellers get their notifications (bell); admins get the announcements they manage.
 const [notifications,announcements,hotels,menuPublic,banners]=await Promise.all([tourist?notificationsFor(u):undefined,admin?announcementList():undefined,
   admin?hotelList():undefined,tourist?undefined:menuIsPublic(),tourist?liveBanners(new Set(visible.map(v=>v.id))):managedBanners(admin?undefined:u.id)]);
 return {user:u,venues:visible,banners,
   bookings:br.map(x=>x.payload).filter(b=>admin||b.userId===u.id||partner&&owned.has(b.venueId)),
   favorites:fr.map(x=>x.venue_id),reviews,feedback,
   ...(admin?{users:people.map(x=>({...x.payload,id:x.id,email:x.email,role:accountRole(x.email,x.role)}))}:{}),
   ...(partnerRequests?{partnerRequests}:{}),
   cities,categoryConfig,subcategoryConfig,...(tourist?{hiddenGuide,notifications}:{}),...(announcements?{announcements}:{}),...(hotels?{hotels}:{}),...(menuPublic===undefined?{}:{menuPublic}),
   mode:'live',revision:new Date().toISOString()};
}
type PartnerRequestRow={user_id:string;status:PartnerRequest['status'];version:number;payload:Partial<PartnerRequest>;created_at:string;updated_at:string};
function partnerRequestFrom(row:PartnerRequestRow,person?:{email:string;payload:Profile}):PartnerRequest{
 const p=row.payload||{};
 return {userId:row.user_id,status:row.status,version:row.version,businessName:p.businessName||'',category:p.category||'',
  district:p.district||'',phone:p.phone||'',website:p.website||'',note:p.note||'',decisionNote:p.decisionNote||'',
  ...(person?{email:person.email,name:person.payload?.name||''}:{}),createdAt:row.created_at,updatedAt:row.updated_at};
}
export async function partnerRequestOf(userId:string):Promise<PartnerRequest|null>{
 const rows=await list<PartnerRequestRow>('cg_partner_requests',{user_id:'eq.'+userId});
 return rows.length?partnerRequestFrom(rows[0]):null;
}
async function allPartnerRequests(people:{id:string;email:string;payload:Profile}[]):Promise<PartnerRequest[]>{
 const rows=await list<PartnerRequestRow>('cg_partner_requests',{order:'updated_at.desc',limit:'200'});
 const byId=new Map(people.map(p=>[p.id,p]));
 return rows.map(r=>partnerRequestFrom(r,byId.get(r.user_id)));
}
export function handleError(e:unknown){
 console.error(JSON.stringify({event:'api_error',code:e instanceof AppError||e instanceof DataError?e.code:'internal_error'}));
 if(e instanceof AppError)return Response.json({error:e.code},{status:e.status});
 if(e instanceof DataError)return Response.json({error:e.code},{status:e.status});
 return Response.json({error:'storage_unavailable'},{status:503});
}
