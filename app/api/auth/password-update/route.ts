import {z} from 'zod';
import {env} from 'cloudflare:workers';
import {supabaseConfig} from '@/lib/supabase/config';
import {jsonBody,sameOrigin,enforceLimit} from '@/lib/http-security';
import {AppError} from '@/lib/errors';

export const dynamic='force-dynamic';
const noStore={'Cache-Control':'no-store'};
const schema=z.object({
 accessToken:z.string().min(40).max(8192),
 password:z.string().min(15).max(128)
});

export async function POST(req:Request){
 try{
  sameOrigin(req);
  const input=schema.parse(await jsonBody(req));
  await enforceLimit(env.AUTH_ACCOUNT_RATE_LIMITER,'password-update:'+input.accessToken.slice(-48));
  const cfg=supabaseConfig();
  if(!cfg)throw new AppError('supabase_not_configured',503);
  // The recovery access token is short-lived and supplied only from the email redirect fragment.
  const response=await fetch(cfg.url+'/auth/v1/user',{
   method:'PUT',headers:{apikey:cfg.key,Authorization:'Bearer '+input.accessToken,'Content-Type':'application/json'},
   body:JSON.stringify({password:input.password}),cache:'no-store',signal:AbortSignal.timeout(10000)
  });
  if(!response.ok){
   if(response.status===400||response.status===401||response.status===403)throw new AppError('recovery_link_invalid',400);
   if(response.status===429)throw new AppError('rate_limited',429);
   throw new AppError('password_update_unavailable',503);
  }
  return Response.json({updated:true},{headers:noStore});
 }catch(e){
  const error=e instanceof AppError?e:e instanceof z.ZodError?new AppError('invalid_input',400):new AppError('password_update_unavailable',503);
  return Response.json({error:error.code},{status:error.status,headers:noStore});
 }
}
