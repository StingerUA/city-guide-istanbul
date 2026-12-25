import {env} from 'cloudflare:workers';
import {profile,AppError} from '@/lib/server';
import {refreshSupabaseSession} from '@/lib/supabase/auth';
import {dataRequest} from '@/lib/supabase/data';

/** Shared by both assistants: City Guide (travellers) and Lale (partners). One model, one key, one monthly limit. */
export const MONTHLY_LIMIT=4.50;
export const REQUEST_RESERVE=0.01;
export const MODEL='gemini-3.5-flash-lite';
export const FREE_TIER=true;

/** The signed-in person; an expired access token is refreshed once. */
export async function assistantProfile() {
 let refreshed=await refreshSupabaseSession();
 try {
  return await profile(refreshed||undefined);
 } catch(e) {
  if(!refreshed&&e instanceof AppError&&e.code==='signin_required') {
   refreshed=await refreshSupabaseSession(true);
   if(refreshed)return profile(refreshed);
  }
  throw e;
 }
}
export function geminiKey():string{
 const key=(env as unknown as Record<string,string|undefined>).GEMINI_API_KEY;
 if(!key)throw new AppError('ai_not_configured',503);
 return key;
}
export type GeminiUsage={inputTokens:number;outputTokens:number};
export type GeminiResult={text:string}&GeminiUsage;
export async function callGemini(apiKey:string,body:unknown,timeout=25000):Promise<GeminiResult>{
 const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+MODEL+':generateContent',{
  method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},
  body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)
 });
 if(!response.ok){
  let providerError:{error?:{code?:number;status?:string;message?:string}}={};
  try{providerError=await response.json() as typeof providerError}catch{}
  console.error(JSON.stringify({event:'gemini_provider_error',httpStatus:response.status,
   providerStatus:providerError.error?.status||'unknown',
   providerCode:providerError.error?.code||response.status,
   providerMessage:(providerError.error?.message||'').slice(0,500)}));
  throw new AppError(response.status===429?'ai_provider_busy':response.status===400?'ai_provider_rejected':'ai_provider_error',503);
 }
 const result=await response.json() as {candidates?:{content?:{parts?:{text?:string;thought?:boolean}[]}}[];usageMetadata?:{promptTokenCount?:number;candidatesTokenCount?:number}};
 const text=result.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join('').trim();
 if(!text)throw new AppError('ai_empty_response',503);
 return {text,inputTokens:result.usageMetadata?.promptTokenCount||0,outputTokens:result.usageMetadata?.candidatesTokenCount||0};
}
export function aiCost({inputTokens,outputTokens}:GeminiUsage){
 return FREE_TIER?0:(inputTokens&&outputTokens?(inputTokens*0.30+outputTokens*2.50)/1_000_000:REQUEST_RESERVE);
}
/** Reserves room in the monthly budget (paid tier only). Call the returned function with the real cost, or 0 after a failure. */
export async function reserveBudget():Promise<(actual:number)=>Promise<void>>{
 if(FREE_TIER)return async()=>{};
 const month=new Date().toISOString().slice(0,7);
 const ok=await dataRequest<boolean>('/rest/v1/rpc/cg_ai_reserve','POST',{},{p_month:month,p_amount:REQUEST_RESERVE,p_limit:MONTHLY_LIMIT});
 if(!ok)throw new AppError('ai_monthly_budget_reached',429);
 let settled=false;
 return async actual=>{
  if(settled)return;
  settled=true;
  await dataRequest('/rest/v1/rpc/cg_ai_settle','POST',{},{p_month:month,p_reserved:REQUEST_RESERVE,p_actual:actual});
 };
}

type GeminiPart={text:string}|{inlineData:{mimeType:string;data:string}};
/** One question with a JSON answer (null when it is not JSON). Keeps the monthly budget and the usual errors. */
export async function geminiJson(o:{system:string;parts:GeminiPart[];schema:unknown;maxOutputTokens:number;timeout:number;highDetail?:boolean}):Promise<unknown>{
 const apiKey=geminiKey(),settle=await reserveBudget();
 const request=(structured:boolean)=>({
  system_instruction:{parts:[{text:o.system+(structured?'':'\nJSON schema of the answer: '+JSON.stringify(o.schema))}]},
  contents:[{role:'user',parts:o.parts}],
  generationConfig:{temperature:0,maxOutputTokens:o.maxOutputTokens,
   ...(structured?{responseFormat:{text:{mimeType:'APPLICATION_JSON',schema:o.schema}},...(o.highDetail?{mediaResolution:'MEDIA_RESOLUTION_HIGH'}:{})}:{})}
 });
 try{
  let result:GeminiResult;
  try{result=await callGemini(apiKey,request(true),o.timeout)}
  catch(e){
   // A provider that refuses the schema still answers when the format is only described in the instructions.
   if(!(e instanceof AppError)||e.code!=='ai_provider_rejected')throw e;
   result=await callGemini(apiKey,request(false),o.timeout);
  }
  await settle(aiCost(result));
  const start=result.text.indexOf('{'),end=result.text.lastIndexOf('}');
  if(start<0||end<=start)return null;
  try{return JSON.parse(result.text.slice(start,end+1))}catch{return null}
 }catch(e){
  try{await settle(0)}catch{}
  throw e;
 }
}
