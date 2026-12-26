import type {z} from 'zod';
import {list,insert,patch,remove,storageRequest,DataError} from '@/lib/supabase/data';
import {AppError} from './errors';
import type {Profile,Review,Venue} from './model';
import type {reviewInput} from './review-input';
import {shortName} from './reviews';

type Row={id:string;user_id:string;venue_id:string;booking_id:string|null;payload:Review;status:'published'|'hidden';version:number};
const idOf=(url:string)=>url.slice('/api/media/'.length);

export async function reviewPhoto(url:string){return (await list<{payload:Review}>('cg_reviews',{status:'eq.published'},'payload')).some(r=>r.payload.photos?.includes(url))}

/** Photos a traveller took out of a review are erased. Partners may use the same picture in a card, so theirs stay. */
async function erase(urls:string[],u:Profile){
 if(u.role!=='tourist')return;
 for(const url of urls)try{
  const [row]=await list<{key:string}>('cg_uploads',{id:'eq.'+idOf(url),user_id:'eq.'+u.id},'key');
  if(row){await storageRequest('city-guide-photos/'+row.key,'DELETE');await remove('cg_uploads',{id:'eq.'+idOf(url),user_id:'eq.'+u.id})}
 }catch{console.error(JSON.stringify({event:'review_photo_cleanup_failed',id:idOf(url)}))}
}
/** One review per person and place: writing again changes it. The owner's answer and an admin's decision stay. */
export async function saveReview(p:z.infer<typeof reviewInput>,u:Profile,v:Venue,now:string){
 if(v.ownerId===u.id)throw new AppError('own_place',403);
 if(p.photos.length){
  const own=await list<{id:string}>('cg_uploads',{id:'in.('+p.photos.map(idOf).join(',')+')',user_id:'eq.'+u.id},'id');
  if(p.photos.some(url=>!own.some(o=>o.id===idOf(url))))throw new AppError('invalid_image');
 }
 const visits=await list<{id:string}>('cg_bookings',{user_id:'eq.'+u.id,venue_id:'eq.'+v.id,status:'eq.completed'},'id');
 const [old]=await list<Row>('cg_reviews',{user_id:'eq.'+u.id,venue_id:'eq.'+v.id});
 const said={rating:p.rating,text:p.text,photos:p.photos,author:shortName(u.name),visited:visits.length>0};
 if(old){
  const rows=await patch<Row>('cg_reviews',{id:'eq.'+old.id,version:'eq.'+old.version},{version:old.version+1,payload:{...old.payload,...said,editedAt:now,version:old.version+1}});
  if(!rows.length)throw new AppError('conflict',409);
  await erase((old.payload.photos||[]).filter(x=>!p.photos.includes(x)),u);
  return {id:old.id};
 }
 const r:Review={id:crypto.randomUUID(),venueId:v.id,bookingId:'',userId:u.id,...said,createdAt:now,isDemo:v.isDemo};
 try{await insert('cg_reviews',[{id:r.id,user_id:u.id,venue_id:v.id,booking_id:null,payload:r,status:'published',version:1,created_at:now}])}
 catch(e){if(e instanceof DataError&&e.status===409)throw new AppError('conflict',409);throw e}
 return {id:r.id};
}
export async function deleteReview(id:string,u:Profile){
 const [old]=await list<Row>('cg_reviews',{id:'eq.'+id,user_id:'eq.'+u.id});
 if(!old)throw new AppError('not_found',404);
 // A hidden review stays, so it cannot be posted again by deleting it.
 if(old.status==='hidden')throw new AppError('forbidden',403);
 await remove('cg_reviews',{id:'eq.'+id,user_id:'eq.'+u.id});
 await erase(old.payload.photos||[],u);
}
