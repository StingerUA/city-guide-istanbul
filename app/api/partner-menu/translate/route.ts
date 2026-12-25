import {z} from 'zod';
import {env} from 'cloudflare:workers';
import {AppError,handleError,sameOrigin} from '@/lib/server';
import {jsonBody,enforceLimit} from '@/lib/http-security';
import {assistantProfile,geminiJson} from '@/lib/ai';
import {parseTranslation,translateInput,translateInstructions,translateSchema} from '@/lib/menu-draft';
export const dynamic='force-dynamic';

/** A few dish names and menu headings in, the same in the guide's languages out. Saves nothing. */
export async function POST(req:Request){
 try{
  sameOrigin(req);
  const u=await assistantProfile();
  if(u.role==='tourist')throw new AppError('forbidden',403);
  await enforceLimit(env.USER_WRITE_RATE_LIMITER,'partner-menu:'+u.id);
  const p=translateInput.parse(await jsonBody(req,40000));
  const numbered=(list:string[])=>list.map((text,i)=>({i:i+1,text}));
  const json=await geminiJson({system:translateInstructions,schema:translateSchema,maxOutputTokens:16384,timeout:60000,
   parts:[{text:JSON.stringify({items:numbered(p.items),sections:numbered(p.sections)})}]});
  const answer=parseTranslation(json,p.items.length,p.sections.length);
  if(!answer||!answer.items.concat(answer.sections).some(t=>t.en))throw new AppError('ai_empty_response',503);
  return Response.json(answer,{headers:{'Cache-Control':'no-store'}});
 }catch(e){
  if(e instanceof z.ZodError)return Response.json({error:'invalid_input'},{status:400});
  return handleError(e);
 }
}
