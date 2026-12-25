import {z} from 'zod';
import {handleError,sameOrigin} from '@/lib/server';
import {jsonBody} from '@/lib/http-security';
import {countHotel} from '@/lib/hotels-server';
import {HOTEL_CODE} from '@/lib/hotels';
import {languageOptions,type Lang} from '@/lib/model';
export const dynamic='force-dynamic';

const input=z.object({code:z.string().regex(HOTEL_CODE),event:z.enum(['open','signin']),lang:z.enum(languageOptions.map(o=>o.value) as [Lang,...Lang[]])});
/** Counts one opening of a hotel page, or one guest who signed in after it. No account, address or device is stored. */
export async function POST(req:Request){
 try{
  sameOrigin(req);
  const p=input.parse(await jsonBody(req,500));
  return Response.json({counted:await countHotel(p.code,p.event,p.lang)},{headers:{'Cache-Control':'no-store'}});
 }catch(e){
  if(e instanceof z.ZodError)return Response.json({error:'invalid_input'},{status:400});
  return handleError(e);
 }
}
