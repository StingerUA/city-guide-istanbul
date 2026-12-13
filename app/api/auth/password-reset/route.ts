import {z} from 'zod';
import {env} from 'cloudflare:workers';
import {supabaseConfig} from '@/lib/supabase/config';
import {jsonBody,sameOrigin,enforceLimit} from '@/lib/http-security';
import {AppError} from '@/lib/errors';

export const dynamic='force-dynamic';
const noStore={'Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
const schema=z.object({email:z.string().trim().email().max(254),lang:z.enum(['ru','tr','en','de','fr','es','it','pt','ar','zh','ja','ko']).optional()});

export async function POST(req:Request){
 try{
  sameOrigin(req);
  const input=schema.parse(await jsonBody(req));
  const email=input.email.toLowerCase();
  await enforceLimit(env.AUTH_ACCOUNT_RATE_LIMITER,'password-reset:'+email);
  const cfg=supabaseConfig();
  if(!cfg)throw new AppError('supabase_not_configured',503);
  const redirectUrl=new URL('/reset-password',new URL(req.url).origin);\n  if(input.lang)redirectUrl.searchParams.set('lang',input.lang);\n  const redirectTo=redirectUrl.toString();
  const response=await fetch(cfg.url+'/auth/v1/recover?redirect_to='+encodeURIComponent(redirectTo),{
   method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},
   body:JSON.stringify({email}),cache:'no-store',signal:AbortSignal.timeout(10000)
  });
  if(response.status===429)throw new AppError('rate_limited',429);
  if(!response.ok)throw new AppError('password_reset_unavailable',503);
  // Always return the same response, whether or not the address belongs to an account.
  return Response.json({sent:true},{headers:noStore});
 }catch(e){
  const error=e instanceof AppError?e:e instanceof z.ZodError?new AppError('invalid_input',400):new AppError('password_reset_unavailable',503);
  return Response.json({error:error.code},{status:error.status,headers:noStore});
 }
}
