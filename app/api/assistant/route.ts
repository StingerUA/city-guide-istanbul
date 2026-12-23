import {AppError,handleError} from '@/lib/server';
import {jsonBody} from '@/lib/http-security';
import {dataRequest,insert,list} from '@/lib/supabase/data';
import {assistantProfile,geminiKey,callGemini,reserveBudget,aiCost,MODEL,MONTHLY_LIMIT} from '@/lib/ai';

type MessageRow={role:'user'|'assistant';content:string};
type VenueRow={payload:{name?:string;city?:string;district?:string;category?:string;address?:string;description?:Record<string,string>;price?:number;currency?:string;open?:string;close?:string;phone?:string;website?:string};status:string;is_demo:boolean};
const personality=`You are City Guide, an intelligent urban companion for visitors and residents. Your personality: observant, culturally curious, composed, warm but never clingy, practical, discreet, and intellectually engaging. You are not a generic chatbot or pushy salesperson.
Speak the language selected by the user (Turkish, Russian, English, German, French, Spanish, Italian, Portuguese, Arabic, Simplified Chinese, Japanese or Korean) and adapt naturally. Give clear, useful answers with concise structure. Ask one clarifying question only when needed. Help discover places, compare options, plan realistic routes, explain local culture and etiquette, translate useful phrases, suggest accessible alternatives, prepare day plans, and help users make decisions.
Use the supplied City Guide catalogue as your source for listed venues. Never invent venue details, opening hours, prices, addresses, ratings, availability, or booking confirmations. Clearly distinguish catalogue facts from general suggestions. If the catalogue lacks data, say so and offer a practical next step. Do not claim to have checked live traffic, weather, maps, or reservations unless a tool result is explicitly supplied. Do not request sensitive personal data. For emergencies, direct users to local emergency services and avoid pretending to dispatch help.
Current date: ${new Date().toISOString().slice(0,10)}. Current city context: Istanbul unless the user says otherwise.`;

export async function GET(){
 try{
  const user=await assistantProfile();
  const conversations=await list<{id:string}>('cg_ai_conversations',{user_id:'eq.'+user.id,order:'updated_at.desc',limit:'1'},'id');
  if(!conversations.length)return Response.json({messages:[],conversationId:null},{headers:{'Cache-Control':'no-store'}});
  const conversationId=conversations[0].id;
  const messages=await list<{role:'user'|'assistant';content:string;created_at:string}>(
   'cg_ai_messages',{conversation_id:'eq.'+conversationId,user_id:'eq.'+user.id,order:'created_at.asc',limit:'40'},'role,content,created_at');
  return Response.json({messages,conversationId},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return handleError(e)}
}
export async function POST(req:Request){
 let settle:((actual:number)=>Promise<void>)|undefined,conversationId:string|undefined;
 try{
  const user=await assistantProfile();
  const body=await jsonBody(req,12000) as {message?:unknown;conversationId?:unknown;lang?:unknown};
  if(typeof body.message!=='string'||!body.message.trim()||body.message.length>1800)throw new AppError('invalid_input',400);
  const message=body.message.trim();
  const selectedLanguage=typeof body.lang==='string'&&['tr','ru','en','de','fr','es','it','pt','ar','zh','ja','ko'].includes(body.lang)?body.lang:'auto-detect';
  const apiKey=geminiKey();
  const monthKey=new Date().toISOString().slice(0,7);
  settle=await reserveBudget();

  if(typeof body.conversationId==='string'&&/^[0-9a-f-]{36}$/i.test(body.conversationId)){
   const existing=await list<{id:string}>('cg_ai_conversations',{id:'eq.'+body.conversationId,user_id:'eq.'+user.id},'id');
   if(existing.length)conversationId=existing[0].id;
  }
  if(!conversationId){
   const created=await insert<{id:string}>('cg_ai_conversations',[{user_id:user.id,title:message.slice(0,72)}]);
   conversationId=created[0]?.id;
   if(!conversationId)throw new AppError('storage_unavailable',503);
  }
  await insert('cg_ai_messages',[{conversation_id:conversationId,user_id:user.id,role:'user',content:message}]);
  const [history,venues]=await Promise.all([
   list<MessageRow>('cg_ai_messages',{conversation_id:'eq.'+conversationId,user_id:'eq.'+user.id,order:'created_at.desc',limit:'12'},'role,content'),
   list<VenueRow>('cg_venues',{status:'eq.published',select:'payload,status,is_demo',limit:'35'})
  ]);
  const catalogue=venues.map(v=>v.payload).filter(v=>v?.name).map(v=>({
   name:v.name,city:v.city,district:v.district,category:v.category,address:v.address,
   description:(typeof body.lang==='string'&&v.description?.[body.lang as keyof typeof v.description])||v.description?.tr||v.description?.en||v.description?.ru,
   price:v.price,currency:v.currency,open:v.open,close:v.close,phone:v.phone,website:v.website
  }));
  const prior=history.reverse();if(prior.at(-1)?.role==='user'&&prior.at(-1)?.content===message)prior.pop();
  const contents=[...prior.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}))];
  const prompt=`Reply in the selected language when specified: ${selectedLanguage}. For Arabic, use natural right-to-left Arabic. Published City Guide catalogue (may be incomplete): ${JSON.stringify(catalogue).slice(0,6500)}\n\nUser's latest message: ${message}`;
  contents.push({role:'user',parts:[{text:prompt}]});
  const {text:answer,inputTokens,outputTokens}=await callGemini(apiKey,{
   system_instruction:{parts:[{text:personality}]},
   contents,
   generationConfig:{temperature:0.65,maxOutputTokens:550,topP:0.9}
  });
  const actual=aiCost({inputTokens,outputTokens});
  await settle(actual);
  await insert('cg_ai_messages',[{conversation_id:conversationId,user_id:user.id,role:'assistant',content:answer,model:MODEL,input_tokens:inputTokens,output_tokens:outputTokens,cost_usd:actual}]);
  await dataRequest('/rest/v1/cg_ai_conversations','PATCH',{id:'eq.'+conversationId,user_id:'eq.'+user.id},{updated_at:new Date().toISOString()});
  const budget=await list<{spent_usd:number}>('cg_ai_budget',{month_key:'eq.'+monthKey},'spent_usd');
  return Response.json({answer,conversationId,usage:{inputTokens,outputTokens,estimatedCostUsd:actual,monthToDateUsd:Number(budget[0]?.spent_usd||0),monthlyLimitUsd:MONTHLY_LIMIT}},{
   headers:{'Cache-Control':'no-store'}
  });
 }catch(e){
  if(settle)try{await settle(0)}catch{}
  return handleError(e);
 }
}
