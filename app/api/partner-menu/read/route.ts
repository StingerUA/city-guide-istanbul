import {env} from 'cloudflare:workers';
import {AppError,boundedBody,handleError,sameOrigin} from '@/lib/server';
import {enforceLimit} from '@/lib/http-security';
import {assistantProfile,geminiJson} from '@/lib/ai';
import {imageType} from '@/lib/image-bytes';
import {parseRead,readInstructions,readSchema} from '@/lib/menu-draft';
export const dynamic='force-dynamic';

/**
 * One photo of a menu in, a list of dishes and prices out. The photo goes to Gemini and is not stored in
 * City Guide; nothing is saved here either. The owner checks the list in Lale's chat first.
 */
export async function POST(req:Request){
 try{
  sameOrigin(req);
  const u=await assistantProfile();
  if(u.role==='tourist')throw new AppError('forbidden',403);
  await enforceLimit(env.USER_WRITE_RATE_LIMITER,'partner-menu:'+u.id);
  const bytes=await boundedBody(req,4*1024*1024,'image_too_large');
  const mimeType=imageType(bytes);
  if(!mimeType)throw new AppError('invalid_image');
  const json=await geminiJson({system:readInstructions,schema:readSchema,maxOutputTokens:16384,timeout:60000,highDetail:true,
   parts:[{text:'Copy this menu.'},{inlineData:{mimeType,data:Buffer.from(bytes).toString('base64')}}]});
  const menu=parseRead(json);
  if(!menu)throw new AppError('ai_empty_response',503);
  return Response.json(menu,{headers:{'Cache-Control':'no-store'}});
 }catch(e){return handleError(e)}
}
