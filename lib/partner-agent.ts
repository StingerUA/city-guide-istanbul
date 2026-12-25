import {z} from 'zod';
import {categories,languageOptions,venueLocations,MENU_MAX,type Category,type Lang,type Service,type Venue,type VenueLocation} from './model';
import {provinceOf} from './content-config';
import {venueInput,image} from './validation';

/**
 * Lale, the partner assistant: everything she can change in a business card, in one place.
 * An operation is only a proposal. The partner sees it as a card in the chat and confirms it;
 * then applyOps() builds the new venue and the usual saveVenue action stores it with all its checks.
 *
 * To teach her something new: add an operation to opSchema, apply it in applyOps(), describe it in
 * components/partner-assistant.tsx (opLine) and, for the AI, in aiOpSchema + fromAi().
 * The AI (app/api/partner-assistant) and the button scripts produce the same operations.
 */
const langs=languageOptions.map(o=>o.value);
export type Texts=Partial<Record<Lang,string>>;
const texts=(max:number)=>z.object(Object.fromEntries(langs.map(l=>[l,z.string().trim().max(max).optional()])) as Record<Lang,z.ZodOptional<z.ZodString>>);
const uploaded=image.refine(v=>v.startsWith('/api/media/'));
const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const lat=z.number().min(-90).max(90),lng=z.number().min(-180).max(180);
const price=z.number().min(0).max(1000000);
const itemId=z.string().min(1).max(100);

/** Simple fields and the values each accepts. */
export const fieldSchemas={
 name:z.string().trim().min(2).max(160),
 phone:z.string().trim().regex(/^[+0-9 ()-]{5,40}$/),
 website:z.string().trim().max(2048).regex(/^https:\/\/[^\s.]+\.\S+$/),
 district:z.string().trim().min(2).max(100),
 city:z.string().trim().min(2).max(100).refine(v=>!!provinceOf(v)),
 subcategory:z.string().trim().min(1).max(100),
 open:time,close:time,
 price,currency:z.enum(['TRY','USD','EUR']),
 discount:z.number().min(0).max(90),
 capacity:z.number().int().min(1).max(10000),
 bookingType:z.enum(['table','rental','appointment','ticket','stay','none']),
 alcohol:z.boolean(),
} as const;
export type AgentField=keyof typeof fieldSchemas;
export const agentFields=Object.keys(fieldSchemas) as AgentField[];

export const opSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('create'),name:fieldSchemas.name,category:z.enum(categories),locationId:z.string().uuid(),address:z.string().trim().max(500),lat:lat.optional(),lng:lng.optional()}),
 z.object({type:z.literal('set'),field:z.enum(agentFields as [AgentField,...AgentField[]]),value:z.union([z.string(),z.number(),z.boolean()])}),
 z.object({type:z.literal('describe'),text:texts(4000)}),
 z.object({type:z.literal('menuAdd'),id:z.string().uuid(),name:texts(200),section:texts(120).optional(),price,duration:z.number().int().min(1).max(1440).optional(),photo:uploaded.optional()}),
 z.object({type:z.literal('menuEdit'),id:itemId,name:texts(200).optional(),section:texts(120).optional(),price:price.optional(),photo:uploaded.optional()}),
 z.object({type:z.literal('menuRemove'),id:itemId}),
 z.object({type:z.literal('photosAdd'),urls:z.array(uploaded).min(1).max(60)}),
 z.object({type:z.literal('cover'),url:uploaded}),
 z.object({type:z.literal('branchAdd'),id:z.string().uuid(),label:z.string().trim().min(1).max(100),address:z.string().trim().max(500),lat:lat.optional(),lng:lng.optional()}),
 z.object({type:z.literal('branchEdit'),id:itemId,label:z.string().trim().min(1).max(100).optional(),address:z.string().trim().max(500).optional(),move:z.boolean().optional(),lat:lat.optional(),lng:lng.optional()}),
 z.object({type:z.literal('branchRemove'),id:itemId}),
 z.object({type:z.literal('status'),value:z.enum(['draft','pending','archived'])}),
]);
export type AgentOp=z.infer<typeof opSchema>;
/** venueId null: the operations create a new business. */
export type Proposal={venueId:string|null;ops:AgentOp[]};

export const defaultBooking:Partial<Record<Category,Venue['bookingType']>>={restaurant:'table',rent:'rental',beauty:'appointment',clinic:'appointment',hotel:'stay',fun:'ticket',museum:'ticket'};

/** Operations that cannot be saved until the partner has put the pin on the map. */
export function needsPin(op:AgentOp):boolean{
 return (op.type==='create'||op.type==='branchAdd'||op.type==='branchEdit'&&!!op.move)&&(op.lat===undefined||op.lng===undefined);
}
const emptyTexts=()=>Object.fromEntries(langs.map(l=>[l,''])) as Venue['description'];
const clean=(t:Texts|undefined):Texts=>Object.fromEntries(Object.entries(t||{}).filter(([,v])=>!!v?.trim())) as Texts;
/** Travellers fall back to Turkish: a name given in another language also fills an empty Turkish field. */
function named(base:Venue['description'],add:Texts|undefined):Venue['description']{
 const next={...base,...clean(add)};
 if(!next.tr)next.tr=next.en||next.ru||Object.values(clean(add))[0]||'';
 return next;
}

/** The heading a dish stands under; a card without headings stays without them. */
const sectionOf=(base:Service['section'],add:Texts|undefined)=>Object.keys(clean(add)).length?{section:named(base||emptyTexts(),add)}:{};

export class AgentError extends Error{constructor(public code:'not_found'|'pin_missing'|'too_many'|'invalid'){super(code)}}

/** The venue after the operations; the original object is never changed. */
export function applyOps(base:Venue|null,ops:AgentOp[]):Venue{
 let v:Venue|null=base?structuredClone(base):null;
 const points=():VenueLocation[]=>{
  // Records from before branches existed get a proper id the first time their points change.
  return venueLocations(v!).map(p=>p.id==='main'?{...p,id:crypto.randomUUID(),label:p.label||v!.name}:p);
 };
 const setPoints=(next:VenueLocation[])=>{v={...v!,locations:next,lat:next[0].lat,lng:next[0].lng,address:next[0].address}};
 for(const op of ops){
  if(needsPin(op))throw new AgentError('pin_missing');
  if(op.type==='create'){
   if(v)throw new AgentError('invalid');
   v={id:'',name:op.name,category:op.category,subcategory:'',city:'İstanbul',district:'',address:op.address,lat:op.lat!,lng:op.lng!,
    description:emptyTexts(),image:'',gallery:[],locations:[{id:op.locationId,label:op.name.slice(0,100),address:op.address,lat:op.lat!,lng:op.lng!}],
    phone:'',website:'',open:'09:00',close:'22:00',price:0,currency:'TRY',bookingType:defaultBooking[op.category]||'none',capacity:10,alcohol:false,
    barberAudience:'both',status:'draft',isDemo:false,ownerId:'',updatedAt:'',version:0,discount:0,services:[]};
   continue;
  }
  if(!v)throw new AgentError('not_found');
  const current:Venue=v;
  if(op.type==='set'){
   const value=fieldSchemas[op.field].safeParse(op.value);
   if(!value.success)throw new AgentError('invalid');
   v={...current,[op.field]:op.field==='city'?provinceOf(String(value.data))!.name:value.data};
  }else if(op.type==='describe')v={...current,description:named(current.description,op.text)};
  else if(op.type==='menuAdd'){
   if(!Object.keys(clean(op.name)).length)throw new AgentError('invalid');
   if(current.services.length>=MENU_MAX)throw new AgentError('too_many');
   v={...current,services:[...current.services,{id:op.id,name:named(emptyTexts(),op.name),...sectionOf(undefined,op.section),price:op.price,duration:op.duration||60,image:op.photo||''}]};
  }else if(op.type==='menuEdit'){
   if(!current.services.some(s=>s.id===op.id))throw new AgentError('not_found');
   v={...current,services:current.services.map((s):Service=>s.id!==op.id?s:{...s,name:named(s.name,op.name),...sectionOf(s.section,op.section),price:op.price??s.price,image:op.photo||s.image})};
  }else if(op.type==='menuRemove'){
   if(!current.services.some(s=>s.id===op.id))throw new AgentError('not_found');
   v={...current,services:current.services.filter(s=>s.id!==op.id)};
  }else if(op.type==='photosAdd'||op.type==='cover'){
   const urls=op.type==='cover'?[op.url]:op.urls;
   const gallery=[...new Set([...(op.type==='cover'?urls:[]),...current.gallery,...urls])];
   if(gallery.length>60)throw new AgentError('too_many');
   v={...current,gallery,image:op.type==='cover'?op.url:isPlaceholder(current.image)?urls[0]:current.image};
  }else if(op.type==='branchAdd'){
   const list=points();
   if(list.length>=50)throw new AgentError('too_many');
   setPoints([...list,{id:op.id,label:op.label,address:op.address,lat:op.lat!,lng:op.lng!}]);
  }else if(op.type==='branchEdit'||op.type==='branchRemove'){
   const old=venueLocations(current),index=old.findIndex(p=>p.id===op.id);
   if(index<0)throw new AgentError('not_found');
   const list=points();
   if(op.type==='branchRemove'){
    if(list.length<2)throw new AgentError('invalid');
    setPoints(list.filter((_,i)=>i!==index));
   }else setPoints(list.map((p,i)=>i!==index?p:{...p,label:op.label??p.label,address:op.address??p.address,...(op.move?{lat:op.lat!,lng:op.lng!}:{})}));
  }else if(op.type==='status')v={...current,status:op.value};
 }
 if(!v||!venueInput.safeParse({...v,id:v.id||undefined}).success)throw new AgentError('invalid');
 return v;
}

/** The same operations with the missing pins filled in, so a proposal can be checked before the partner places them. */
export function withPins(ops:AgentOp[],pins:Record<number,{lat:number;lng:number}>):AgentOp[]{
 return ops.map((op,i)=>pins[i]&&(op.type==='create'||op.type==='branchAdd'||op.type==='branchEdit')?{...op,...pins[i]}:op);
}
/** Would these operations save? (pins that the partner still has to place count as placed) */
export function canApply(base:Venue|null,ops:AgentOp[]):boolean{
 if(!ops.length)return false;
 try{applyOps(base,withPins(ops,Object.fromEntries(ops.flatMap((op,i)=>needsPin(op)?[[i,{lat:41,lng:29}]]:[]))));return true}catch{return false}
}

export const isPlaceholder=(url:string)=>!url||url.startsWith('/images/categories/')||url.startsWith('/images/worship/');

/* ---------- Advice: what is missing in a card, most useful first ---------- */
export type TipKey='cover'|'location'|'phone'|'description'|'menu'|'gallery'|'menuPhotos'|'descriptionLangs'|'menuLangs'|'website'|'publish';
export type Tip={key:TipKey;weight:number;done:boolean};
/** The languages most visitors read; a text in all three counts as translated. */
const mainLangs:Lang[]=['tr','en','ru'];
const translatedText=(t:Venue['description'])=>mainLangs.every(l=>!!t?.[l]?.trim());
export function venueTips(v:Venue):Tip[]{
 const hasText=langs.some(l=>!!v.description?.[l]?.trim());
 const menu=v.services||[];
 // A menu or price list makes sense where something can be booked or bought.
 const wantsMenu=v.bookingType!=='none'||v.category==='nightlife';
 const tips:Tip[]=[
  {key:'cover',weight:20,done:!isPlaceholder(v.image)},
  {key:'location',weight:15,done:!!(v.lat||v.lng)},
  {key:'phone',weight:12,done:!!v.phone},
  {key:'description',weight:13,done:hasText},
  ...(wantsMenu?[{key:'menu' as const,weight:15,done:menu.length>=3}]:[]),
  {key:'gallery',weight:10,done:v.gallery.filter(g=>!isPlaceholder(g)).length>=5},
  ...(menu.length?[{key:'menuPhotos' as const,weight:5,done:menu.every(s=>!!s.image)}]:[]),
  ...(hasText?[{key:'descriptionLangs' as const,weight:5,done:translatedText(v.description)}]:[]),
  ...(menu.length?[{key:'menuLangs' as const,weight:5,done:menu.every(s=>translatedText(s.name))}]:[]),
  {key:'website',weight:3,done:!!v.website},
 ];
 // Sending for review comes last and only once the basics are there.
 if(tips.filter(t=>['cover','location','phone','description'].includes(t.key)).every(t=>t.done))
  tips.push({key:'publish',weight:7,done:v.status==='pending'||v.status==='published'});
 return tips;
}
export function venueScore(v:Venue):number{
 const tips=venueTips(v),total=tips.reduce((s,t)=>s+t.weight,0);
 return Math.round(tips.filter(t=>t.done).reduce((s,t)=>s+t.weight,0)/total*100);
}

/* ---------- Reading typed answers without AI ---------- */
/** "1.250", "1 250,50", "120" -> number */
export function parsePrice(raw:string):number|null{
 let s=raw.replace(/\s/g,'');
 if(/^\d{1,3}([.,]\d{3})+$/.test(s))s=s.replace(/[.,]/g,'');
 else if(/,\d{1,2}$/.test(s))s=s.replace(/\./g,'').replace(',','.');
 else s=s.replace(/,/g,'');
 const n=Number(s);
 return s&&Number.isFinite(n)&&n>=0&&n<=1000000?n:null;
}
/** One dish per line: "Lahmacun 120", "Adana kebap — 1.250 TL". Null when a line has no price. */
export function parseMenu(text:string):{name:string;price:number}[]|null{
 const rows=text.split(/\n|;/).map(l=>l.trim()).filter(Boolean);
 if(!rows.length||rows.length>40)return null;
 const items=rows.map(line=>{
  const m=line.match(/^(.*?[^\s:=–—-])\s*[\s:=–—-]\s*(\d[\d.,]*(?: \d{3})*)\s*(?:tl|try|₺|лир[аы]?|lira)?\.?$/iu);
  const value=m?parsePrice(m[2]):null;
  const name=m?.[1].replace(/^[-•*\s]+/,'').trim()||'';
  return m&&value!==null&&name.length>=2&&name.length<=200?{name,price:value}:null;
 });
 return items.every(Boolean)?items as {name:string;price:number}[]:null;
}
/** "9-23", "09:00 – 23.30", "с 9 до 23" -> opening and closing time */
export function parseHours(text:string):{open:string;close:string}|null{
 const found=[...text.matchAll(/(?<!\d)(\d{1,2})(?:[:.](\d{2}))?(?!\d)/g)].map(m=>{
  const h=Number(m[1]),min=Number(m[2]||0);
  return h<=24&&min<60?`${String(h%24).padStart(2,'0')}:${String(min).padStart(2,'0')}`:null;
 });
 return found.length===2&&found[0]&&found[1]?{open:found[0],close:found[1]}:null;
}
/** Coordinates typed as "41.0256, 28.9741" or inside a full Google / Yandex / Apple Maps link. */
export function parsePoint(text:string):{lat:number;lng:number}|'short'|null{
 const inTurkey=(la:number,ln:number)=>la>=35&&la<=43&&ln>=25&&ln<=46?{lat:la,lng:ln}:null;
 let s=text;try{s=decodeURIComponent(text)}catch{}
 const yandex=/yandex\./.test(s)&&s.match(/[?&](?:ll|pt)=(\d{2}\.\d+),(\d{2}\.\d+)/);
 if(yandex)return inTurkey(Number(yandex[2]),Number(yandex[1]));
 // The place itself (!3d…!4d…) is more exact than the centre of the view (@…).
 const m=s.match(/!3d(\d{2}\.\d+)!4d(\d{2}\.\d+)/)||s.match(/(?<![\d.])(\d{2}\.\d{3,})\s*[,;\s]\s*(\d{2}\.\d{3,})/);
 if(m)return inTurkey(Number(m[1]),Number(m[2]));
 return /https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co|yandex\.[a-z.]+\/maps\/-\/)/.test(s)?'short':null;
}

/* ---------- AI side: short references instead of ids, one flat shape per operation ---------- */
/** Scripts and pages the AI may offer as buttons under its answer. */
export const agentButtons=['menuPhoto','tableQr','menu','photos','branch','hours','phone','discount','newVenue','tips','publish','bookings','reviews','venues','settings','help'] as const;
export type AgentButton=typeof agentButtons[number];

const textProps=Object.fromEntries(langs.map(l=>[l,{type:'string'}]));
export const aiResponseSchema={
 type:'object',
 properties:{
  reply:{type:'string',description:'Your chat message to the partner'},
  target:{type:'string',enum:['current','new'],description:'new = the operations create a new business'},
  replacesPending:{type:'boolean',description:'true when these operations are the corrected version of the pending card'},
  ops:{type:'array',maxItems:40,items:{type:'object',properties:{
   op:{type:'string',enum:['create','set','describe','menuAdd','menuEdit','menuRemove','photosAdd','cover','branchAdd','branchEdit','branchRemove','status']},
   field:{type:'string',enum:agentFields},
   value:{type:'string',description:'Value for set and status'},
   ref:{type:'string',description:'m1, m2… for menu items; b1, b2… for map points'},
   name:{type:'string',description:'Business or branch name'},
   category:{type:'string'},
   address:{type:'string'},
   text:{type:'object',properties:textProps,description:'Name or description per language'},
   price:{type:'number'},
   duration:{type:'integer'},
   photos:{type:'array',items:{type:'integer'},description:'Numbers of the attached photos, from 1'},
   move:{type:'boolean',description:'branchEdit: the partner wants to move the pin'},
  },required:['op']}},
  buttons:{type:'array',maxItems:3,items:{type:'string',enum:agentButtons}},
  suggestions:{type:'array',maxItems:3,items:{type:'string'},description:'Short messages the partner could send next'},
 },
 required:['reply'],
} as const;

const aiOp=z.object({op:z.string(),field:z.string().optional(),value:z.union([z.string(),z.number(),z.boolean()]).optional(),ref:z.string().optional(),
 name:z.string().optional(),category:z.string().optional(),address:z.string().optional(),text:z.record(z.string(),z.unknown()).optional(),
 price:z.number().optional(),duration:z.number().optional(),photos:z.array(z.number()).optional(),move:z.boolean().optional()});
const aiAnswer=z.object({reply:z.string().trim().min(1).max(4000),target:z.enum(['current','new']).optional().catch(undefined),
 replacesPending:z.boolean().optional().catch(undefined),ops:z.array(z.unknown()).max(60).optional().catch(undefined),
 buttons:z.array(z.unknown()).optional().catch(undefined),suggestions:z.array(z.unknown()).optional().catch(undefined)});

const numeric=new Set<AgentField>(['price','discount','capacity']);
function fieldValue(field:AgentField,value:unknown):unknown{
 if(numeric.has(field))return typeof value==='number'?value:parsePrice(String(value??'').replace(/[^\d.,]/g,''));
 if(field==='alcohol')return value===true||value==='true';
 const s=String(value??'').trim();
 if(field==='website'&&s&&!/^https?:\/\//.test(s))return 'https://'+s;
 if(field==='website')return s.replace(/^http:\/\//,'https://');
 return s;
}
/** One AI operation -> a checked operation, or null when it does not fit this venue. */
function fromAi(raw:unknown,venue:Venue|null,photos:string[],allowedCategories:readonly string[],id:()=>string):AgentOp|null{
 const parsed=aiOp.safeParse(raw);
 if(!parsed.success)return null;
 const o=parsed.data;
 const text=o.text?Object.fromEntries(Object.entries(o.text).filter(([k,v])=>langs.includes(k as Lang)&&typeof v==='string'&&v.trim())):undefined;
 const pick=(o.photos||[]).map(n=>photos[n-1]).filter(Boolean);
 const index=Number(/^[mb](\d{1,3})$/.exec(o.ref||'')?.[1]||0)-1;
 const item=o.ref?.startsWith('m')?venue?.services[index]?.id:undefined;
 const point=o.ref?.startsWith('b')&&venue?venueLocations(venue)[index]?.id:undefined;
 const name=o.name?.trim();
 const draft:Record<string,unknown>|null=
  o.op==='create'?(allowedCategories.includes(o.category||'')?{type:'create',name,category:o.category,address:o.address||'',locationId:id()}:null):
  o.op==='set'?(agentFields.includes(o.field as AgentField)?{type:'set',field:o.field,value:fieldValue(o.field as AgentField,o.value??o.price)}:null):
  o.op==='describe'?(text&&Object.keys(text).length?{type:'describe',text}:null):
  o.op==='menuAdd'?{type:'menuAdd',id:id(),name:text&&Object.keys(text).length?text:name?{tr:name}:undefined,price:o.price,...(o.duration?{duration:o.duration}:{}),...(pick[0]?{photo:pick[0]}:{})}:
  o.op==='menuEdit'?{type:'menuEdit',id:item,...(text&&Object.keys(text).length?{name:text}:{}),...(o.price!==undefined?{price:o.price}:{}),...(pick[0]?{photo:pick[0]}:{})}:
  o.op==='menuRemove'?{type:'menuRemove',id:item}:
  o.op==='photosAdd'?{type:'photosAdd',urls:pick}:
  o.op==='cover'?{type:'cover',url:pick[0]}:
  o.op==='branchAdd'?{type:'branchAdd',id:id(),label:name||o.address?.slice(0,100),address:o.address||''}:
  o.op==='branchEdit'?{type:'branchEdit',id:point,...(name?{label:name}:{}),...(o.address?{address:o.address}:{}),...(o.move?{move:true}:{})}:
  o.op==='branchRemove'?{type:'branchRemove',id:point}:
  o.op==='status'?{type:'status',value:o.value}:null;
 const op=draft&&opSchema.safeParse(draft);
 if(!op||!op.success)return null;
 return op.data.type==='set'&&!fieldSchemas[op.data.field].safeParse(op.data.value).success?null:op.data;
}
export type AgentAnswer={reply:string;proposal:Proposal|null;replacesPending:boolean;dropped:number;buttons:AgentButton[];suggestions:string[]};
/**
 * Turns the model's JSON into something safe to show: unknown references, wrong values and operations that
 * would not save are dropped and counted, so the chat can say that a part was not prepared.
 */
export function readAiAnswer(json:unknown,context:{venue:Venue|null;photos:string[];categories:readonly string[];id?:()=>string}):AgentAnswer|null{
 const parsed=aiAnswer.safeParse(json);
 if(!parsed.success)return null;
 const a=parsed.data,raw=a.ops||[],id=context.id||(()=>crypto.randomUUID());
 const creates=a.target==='new'||raw.some(o=>(o as {op?:string})?.op==='create');
 const venue=creates?null:context.venue;
 const ops=raw.map(o=>fromAi(o,venue,context.photos,context.categories,id)).filter((o):o is AgentOp=>!!o);
 if(creates)ops.sort((x,y)=>Number(y.type==='create')-Number(x.type==='create'));
 // Keep only operations that still work together, one after another.
 const kept:AgentOp[]=[];
 for(const op of ops)if((venue||kept.length||op.type==='create')&&canApply(venue,[...kept,op]))kept.push(op);
 return {reply:a.reply,proposal:kept.length?{venueId:venue?.id??null,ops:kept}:null,replacesPending:!!a.replacesPending&&kept.length>0,
  dropped:raw.length-kept.length,
  buttons:[...new Set((a.buttons||[]).filter((b):b is AgentButton=>agentButtons.includes(b as AgentButton)))].slice(0,3),
  suggestions:(a.suggestions||[]).filter((s):s is string=>typeof s==='string'&&!!s.trim()).map(s=>s.trim().slice(0,80)).slice(0,3)};
}
/** What the AI is told about the selected business (its own data only). */
export function venueForAi(v:Venue){
 const filled=(t:Venue['description'])=>langs.filter(l=>!!t?.[l]?.trim());
 return {name:v.name,status:v.status,category:v.category,subcategory:v.subcategory,city:v.city,district:v.district,
  phone:v.phone,website:v.website,open:v.open,close:v.close,price:v.price,currency:v.currency,discountPercent:v.discount,
  bookingType:v.bookingType,capacity:v.capacity,alcohol:v.alcohol,photos:v.gallery.length,hasCover:!isPlaceholder(v.image),
  description:(v.description.tr||v.description.en||v.description.ru||'').slice(0,900),descriptionLanguages:filled(v.description),
  menu:v.services.slice(0,60).map((s,i)=>({ref:'m'+(i+1),name:s.name.tr||s.name.en||s.name.ru,price:s.price,hasPhoto:!!s.image,languages:filled(s.name).length})),
  mapPoints:venueLocations(v).slice(0,20).map((p,i)=>({ref:'b'+(i+1),label:p.label,address:p.address})),
  missing:venueTips(v).filter(t=>!t.done).map(t=>t.key)};
}
