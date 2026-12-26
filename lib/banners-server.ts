import type {z} from 'zod';
import {list,insert,patch,remove,DataError} from '@/lib/supabase/data';
import {AppError} from './errors';
import type {bannerInput} from './banner-input';
import {BANNER_MAX,bannerLive,type Banner,type BannerStatus} from './banners';
import {istanbulDate} from './model';

type Row={id:string;venue_id:string;owner_id:string;status:BannerStatus;starts_on:string;ends_on:string;version:number;payload:Pick<Banner,'title'|'text'|'image'>;created_at:string};
/** Until the migration has run, the app works as if there were no banners. */
const rows=(filter:Record<string,string>)=>list<Row>('cg_banners',filter).catch(e=>{
 if(e instanceof DataError&&e.code==='missing_table')return [] as Row[];
 throw e;
});
const shape=(r:Row,own:boolean):Banner=>({id:r.id,venueId:r.venue_id,...(own?{ownerId:r.owner_id}:{}),title:r.payload.title||{},text:r.payload.text||{},image:r.payload.image||'',from:r.starts_on,until:r.ends_on,status:r.status,version:r.version});

/** Travellers: approved ones whose dates include today, newest first, for places they can open. */
export async function liveBanners(visible:Set<string>):Promise<Banner[]>{
 const today=istanbulDate();
 return (await rows({status:'eq.published',starts_on:'lte.'+today,ends_on:'gte.'+today,order:'created_at.desc',limit:'60'}))
  .filter(r=>visible.has(r.venue_id)&&bannerLive({status:r.status,from:r.starts_on,until:r.ends_on},today)).slice(0,12).map(r=>shape(r,false));
}
/** Staff: everything, or only the partner's own. */
export async function managedBanners(ownerId?:string):Promise<Banner[]>{
 return (await rows({...(ownerId?{owner_id:'eq.'+ownerId}:{}),order:'created_at.desc',limit:'500'})).map(r=>shape(r,true));
}
/** A picture that travellers see right now in a banner. */
export async function bannerImage(url:string){return (await rows({status:'eq.published'})).some(r=>r.payload.image===url)}

export async function saveBanner(b:z.infer<typeof bannerInput>,user:{id:string;admin:boolean},venueOwner:string,now:string){
 const status:BannerStatus=user.admin?'published':'pending';
 const row={venue_id:b.venueId,owner_id:venueOwner,status,starts_on:b.from,ends_on:b.until,payload:{title:b.title,text:b.text,image:b.image},updated_at:now,updated_by:user.id};
 if(b.id){
  const changed=await patch<Row>('cg_banners',{id:'eq.'+b.id,version:'eq.'+b.version,...(user.admin?{}:{owner_id:'eq.'+user.id})},{...row,version:b.version+1});
  if(!changed.length)throw new AppError('conflict',409);
  return {id:b.id};
 }
 if(!user.admin&&(await rows({owner_id:'eq.'+user.id})).filter(r=>r.status!=='archived').length>=BANNER_MAX)throw new AppError('limit_reached',409);
 const id=crypto.randomUUID();await insert('cg_banners',[{id,...row,version:1,created_at:now}]);
 return {id};
}
export async function setBannerStatus(id:string,version:number,status:BannerStatus,user:{id:string;admin:boolean},now:string){
 // A partner may only take an own banner down.
 if(!user.admin&&status!=='archived')throw new AppError('forbidden',403);
 const changed=await patch<Row>('cg_banners',{id:'eq.'+id,version:'eq.'+version,...(user.admin?{}:{owner_id:'eq.'+user.id})},{status,version:version+1,updated_at:now,updated_by:user.id});
 if(!changed.length)throw new AppError('conflict',409);
}
export async function deleteBanner(id:string,user:{id:string;admin:boolean}){
 await remove('cg_banners',{id:'eq.'+id,...(user.admin?{}:{owner_id:'eq.'+user.id})});
}
