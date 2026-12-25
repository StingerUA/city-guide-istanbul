import {list,insert,insertIgnore,patch,dataRequest,DataError} from '@/lib/supabase/data';
import {AppError} from './errors';
import {isLang,type Lang,type Service,type Venue} from './model';
import {HOTEL_CODE,VENUE_ID,newHotelCode,type Hotel,type HotelCard} from './hotels';

type HotelPayload=Pick<Hotel,'name'|'address'|'district'|'lat'|'lng'|'phone'|'note'>;
type HotelRow={id:string;code:string;active:boolean;version:number;payload:Partial<HotelPayload>;created_at:string;updated_at:string};
type SummaryRow={hotel_id:string;event:'open'|'signin';lang:string;n:number};

/** Until the migration has run, the app works as if there were no hotels. */
const optional=<T>(work:Promise<T>,empty:T)=>work.catch(e=>{
 if(e instanceof DataError&&e.code==='missing_table')return empty;
 throw e;
});
const cardOf=(row:HotelRow):HotelCard=>({code:row.code,name:row.payload.name||'',address:row.payload.address||'',district:row.payload.district||'',
 lat:row.payload.lat||0,lng:row.payload.lng||0,phone:row.payload.phone||''});

export async function hotelByCode(code:string):Promise<HotelCard|null>{
 if(!HOTEL_CODE.test(code))return null;
 const rows=await optional(list<HotelRow>('cg_hotels',{code:'eq.'+code,active:'eq.true'}),[]);
 return rows.length?cardOf(rows[0]):null;
}
export async function hotelList():Promise<Hotel[]>{
 const [rows,summary]=await Promise.all([
  optional(list<HotelRow>('cg_hotels',{order:'created_at.desc',limit:'500'}),[]),
  optional(dataRequest<SummaryRow[]>('/rest/v1/rpc/cg_hotel_summary','POST',{},{p_days:30}),[])
 ]);
 return rows.map(row=>{
  const mine=summary.filter(s=>s.hotel_id===row.id);
  const sum=(event:string)=>mine.filter(s=>s.event===event).reduce((n,s)=>n+s.n,0);
  return {id:row.id,active:row.active,version:row.version,...cardOf(row),note:row.payload.note||'',createdAt:row.created_at,updatedAt:row.updated_at,
   opens:sum('open'),signins:sum('signin'),
   langs:mine.filter(s=>s.event==='open'&&isLang(s.lang)).map(s=>({lang:s.lang as Lang,n:s.n})).sort((a,b)=>b.n-a.n)};
 });
}
export async function saveHotel(input:HotelPayload&{id?:string;version:number;active:boolean},userId:string,now:string):Promise<{id:string;code:string}>{
 const {id,version,active,...payload}=input;
 if(id){
  const rows=await patch<HotelRow>('cg_hotels',{id:'eq.'+id,version:'eq.'+version},{active,version:version+1,payload,updated_at:now,updated_by:userId});
  if(!rows.length)throw new AppError('conflict',409);
  return {id:rows[0].id,code:rows[0].code};
 }
 for(let attempt=0;;attempt++){
  try{
   const row={id:crypto.randomUUID(),code:newHotelCode(),active,version:1,payload,created_at:now,updated_at:now,updated_by:userId};
   await insert('cg_hotels',[row]);
   return {id:row.id,code:row.code};
  }catch(e){
   // The code is already taken by another hotel: try the next one.
   if(!(e instanceof DataError)||e.status!==409||attempt>=3)throw e;
  }
 }
}
export function countHotel(code:string,event:'open'|'signin',lang:Lang):Promise<boolean>{
 return optional(dataRequest<boolean>('/rest/v1/rpc/cg_hotel_hit','POST',{},{p_code:code,p_event:event,p_lang:lang}),false);
}

/* ---------- Table menu (/m/<venue>) ---------- */
const MENU_KEY='menu_qr_public';
/** Off by default: without an account visitors see no real places, a table menu included. An admin can open it. */
export async function menuIsPublic():Promise<boolean>{
 const rows=await list<{value:string}>('cg_meta',{key:'eq.'+MENU_KEY},'value');
 return rows[0]?.value==='on';
}
export async function setMenuPublic(on:boolean){
 const value=on?'on':'off';
 const rows=await patch('cg_meta',{key:'eq.'+MENU_KEY},{value});
 if(!rows.length)await insertIgnore('cg_meta',[{key:MENU_KEY,value}],'key');
}
export type MenuData={id:string;name:string;category:Venue['category'];currency:Venue['currency'];services:Service[];updatedAt:string};
/**
 * The menu behind the QR code on the table. An approved place keeps its menu while a later edit waits for
 * review, so changing one price does not switch off every table; drafts and archived places have none.
 */
export async function venueMenu(id:string):Promise<MenuData|null>{
 if(!VENUE_ID.test(id))return null;
 const rows=await list<{payload:Venue;status:Venue['status']}>('cg_venues',{id:'eq.'+id},'payload,status');
 const v=rows[0]?.payload,status=rows[0]?.status;
 if(!v||v.isDemo||!v.services?.length)return null;
 if(status!=='published'&&!(status==='pending'&&v.approvedAt))return null;
 return {id:v.id,name:v.name,category:v.category,currency:v.currency,services:v.services,updatedAt:v.updatedAt};
}
