import {profile,linkedMedia,AppError,handleError} from '@/lib/server';
import {list,storageRequest} from '@/lib/supabase/data';

export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 try {
  const {id}=await params;
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))throw new AppError('not_found',404);
  const rows=await list<{key:string;content_type:string;user_id:string}>(
    'cg_uploads',{id:'eq.'+id},'key,content_type,user_id');
  if(!rows.length)throw new AppError('not_found',404);
  const row=rows[0],url='/api/media/'+id;
  // Publicly linked images (published places and enabled category/subcategory artwork)
  // are available to guest visitors; unlinked uploads still require an authenticated owner/admin.
  const isPublic=await linkedMedia(url);
  if(!isPublic){
   const u=await profile();
   if(row.user_id!==u.id&&u.role!=='admin'&&
      !await linkedMedia(url,u.role==='partner'?u.id:undefined))
      throw new AppError('forbidden',403);
  }
  const obj=await storageRequest('city-guide-photos/'+row.key);
  return new Response(obj.body,{headers:{
    'Content-Type':row.content_type,'X-Content-Type-Options':'nosniff',
    'Cache-Control':'private, no-store','Content-Disposition':'inline',
    'Cross-Origin-Resource-Policy':'same-origin'
  }});
 }catch(e){return handleError(e)}
}
