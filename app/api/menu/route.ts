import {actor,AppError,handleError} from '@/lib/server';
import {menuIsPublic,venueMenu} from '@/lib/hotels-server';
export const dynamic='force-dynamic';

/** The menu of one place, loaded when a traveller opens it (the catalogue itself carries only its length). */
export async function GET(req:Request){
 try{
  if(!await menuIsPublic())await actor();
  const menu=await venueMenu(new URL(req.url).searchParams.get('venue')||'');
  if(!menu)throw new AppError('not_found',404);
  return Response.json(menu,{headers:{'Cache-Control':'no-store'}});
 }catch(e){return handleError(e)}
}
