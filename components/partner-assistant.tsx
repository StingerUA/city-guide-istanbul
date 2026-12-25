'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Check,Crosshair,ImagePlus,Loader2,RotateCcw,Send,Trash2,X} from 'lucide-react';
import {LaleAvatar} from '@/components/lale-avatar';
import {MenuReview,type MenuCardState} from '@/components/menu-review';
import {MENU_PHOTOS,inPrintedOrder,joinItems,menuOps,rowsFrom,translationBatches,withTranslation,type MenuRow,type ReadItem,type ReadMenu} from '@/lib/menu-draft';
import VenueGeoMap from '@/components/venue-geo-map';
import {currency,translated,venueLocations,type Lang,type Profile,type Venue} from '@/lib/model';
import {provinceOf} from '@/lib/content-config';
import {subcategories,subcategoryLabel,matchesSubcategory} from '@/lib/catalog-design';
import {la} from '@/lib/partner-agent-i18n';
import {AgentError,applyOps,canApply,fieldSchemas,needsPin,parseHours,parseMenu,parsePoint,parsePrice,venueScore,venueTips,withPins,
 type AgentAnswer,type AgentButton,type AgentField,type AgentOp,type Proposal,type TipKey} from '@/lib/partner-agent';

type Point={lat:number;lng:number};
type Line={title:string;before?:string;after:string;images?:string[]};
type CardStatus='open'|'saving'|'applied'|'discarded'|'replaced'|'undone';
type Card={proposal:Proposal;lines:Line[];pins:Record<number,Point>;status:CardStatus;live:boolean;before:Venue|null;savedId?:string};
type Chip={label:string;run:()=>void;strong?:boolean};
type Message={id:string;from:'me'|'lale';text:string;photos?:string[];card?:Card;menu?:MenuCardState;chips?:Chip[]};
/** A script step waiting for a typed answer. */
type Step={name:'menu'|'hours'|'phone'|'discount'|'website'|'branch'|'branchAddress'|'newName'|'newDistrict'|'newAddress'|'newHours'|'newPhone';data:Record<string,string>};
export type LaleRequest={start?:AgentButton;n:number};

type Props={lang:Lang;t:(key:string)=>string;user:Profile|null;guest:boolean;ready:boolean;busy:boolean;venues:Venue[];categories:readonly string[];city:string;
 open:boolean;setOpen:(open:boolean)=>void;request:LaleRequest;promptAuth:()=>void;navigate:(view:string)=>void;edit:(v?:Venue)=>void;showQr:(v:Venue)=>void;
 mutate:(action:string,data:unknown,quiet?:boolean)=>Promise<Record<string,any>|undefined>};

const fieldLabels:Record<AgentField,string>={name:'name',phone:'phone',website:'website',district:'district',city:'city',subcategory:'subcategory',open:'opens',close:'closes',price:'price',currency:'currency',discount:'discount',capacity:'capacity',bookingType:'bookingType',alcohol:'alcohol'};
const MAX_PHOTOS=8;

/** Phone photos are often larger than the 4 MB upload limit: make them smaller in the browser first. */
async function shrink(file:File):Promise<Blob>{
 const accepted=['image/jpeg','image/png','image/webp'].includes(file.type);
 if(accepted&&file.size<1500000)return file;
 try{
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  const context=canvas.getContext('2d')!;
  context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));
  if(blob)return blob;
 }catch{/* fall through: the server decides about the original */}
 return file;
}
async function uploadPhoto(file:File):Promise<string>{
 const form=new FormData();form.append('file',await shrink(file),'photo');
 const response=await fetch('/api/upload',{method:'POST',body:form});
 const data=await response.json() as {url?:string;error?:string};
 if(!response.ok||!data.url)throw new Error(data.error||'invalid_image');
 return data.url;
}

/** Lale: chat of the partner panel. Button scripts and the AI both end in the same confirmation card. */
export function PartnerAssistant({lang,t,user,guest,ready,busy,venues,categories,city,open,setOpen,request,promptAuth,navigate,edit,showQr,mutate}:Props){
 const [messages,setMessages]=useState<Message[]>([]);
 const [text,setText]=useState('');
 const [thinking,setThinking]=useState(false);
 const [step,setStep]=useState<Step|null>(null);
 const [photos,setPhotos]=useState<string[]>([]);
 const [progress,setProgress]=useState<{n:number;total:number}|null>(null);
 // What Lale is doing with a menu photo right now; the answer can take half a minute.
 const [work,setWork]=useState('');
 const [activeId,setActiveId]=useState('');
 const [happy,setHappy]=useState(false);
 const scroller=useRef<HTMLDivElement>(null),field=useRef<HTMLTextAreaElement>(null),picker=useRef<HTMLInputElement>(null),menuPicker=useRef<HTMLInputElement>(null);
 const venue=useMemo(()=>venues.find(v=>v.id===activeId)||venues[0]||null,[venues,activeId]);
 // Buttons keep working after the page state has moved on: they always read the newest values.
 const now=useRef({venues,venue,messages,photos,step});
 now.current={venues,venue,messages,photos,step};
 const w=useCallback((key:string,vars?:Record<string,string|number>)=>la(key,lang,vars),[lang]);

 /* ---------- Chat memory: this browser tab only, texts without buttons ---------- */
 const storeKey=user&&!guest?'city-guide-lale-'+user.id:'';
 const loaded=useRef('');
 useEffect(()=>{
  if(!storeKey||loaded.current===storeKey)return;
  loaded.current=storeKey;
  try{const saved=JSON.parse(sessionStorage.getItem(storeKey)||'[]') as {from:'me'|'lale';text:string}[];
   if(Array.isArray(saved)&&saved.length)setMessages(m=>m.length?m:saved.map(s=>({id:crypto.randomUUID(),from:s.from,text:String(s.text)})))}catch{}
 },[storeKey]);
 useEffect(()=>{
  if(!storeKey||loaded.current!==storeKey)return;
  try{sessionStorage.setItem(storeKey,JSON.stringify(messages.slice(-30).map(m=>({from:m.from,text:plain(m)}))))}catch{}
 },[messages,storeKey]);
 function plain(m:Message){
  if(m.menu)return m.text+'\n• '+w('menu_count',{n:m.menu.rows.filter(r=>r.keep).length})+(['applied','discarded','undone'].includes(m.menu.status)?' ('+w('st_'+m.menu.status)+')':'');
  if(!m.card)return m.text;
  const state=m.card.status==='open'||m.card.status==='saving'?'':' ('+w('st_'+m.card.status)+')';
  return [m.text,...m.card.lines.map(l=>'• '+l.title+': '+l.after)].filter(Boolean).join('\n')+state;
 }

 const say=useCallback((message:Omit<Message,'id'|'from'>)=>setMessages(m=>[...m,{id:crypto.randomUUID(),from:'lale',...message}]),[]);
 const cheer=()=>{setHappy(true);window.setTimeout(()=>setHappy(false),2600)};
 useEffect(()=>{const el=scroller.current;if(!el||!open)return;
  // A menu to check is taller than the screen: start at its languages and first dishes, not at the buttons below.
  const menu=el.querySelector<HTMLElement>('.lale-row:last-of-type .menu-review');
  if(menu&&now.current.messages.at(-1)?.menu?.status==='open'){el.scrollTo({top:menu.offsetTop-el.offsetTop-12,behavior:'smooth'});return}
  el.scrollTo({top:el.scrollHeight,behavior:messages.length>1?'smooth':'auto'})},[messages.length,thinking,open,progress,work]);
 useEffect(()=>{const el=field.current;if(!el)return;el.style.height='auto';el.style.height=text?Math.min(el.scrollHeight,132)+'px':''},[text]);

 /* ---------- Opening and closing (the phone's back button closes the chat) ---------- */
 const close=useCallback(()=>{if(window.history.state?.lale)window.history.back();else setOpen(false)},[setOpen]);
 useEffect(()=>{
  if(!open)return;
  if(!window.history.state?.lale)window.history.pushState({...window.history.state,lale:true},'');
  const back=()=>setOpen(false);
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!document.querySelector('[data-slot=dialog-content]'))close()};
  window.addEventListener('popstate',back);window.addEventListener('keydown',key);
  document.documentElement.dataset.lale='open';
  if(window.matchMedia('(min-width:768px)').matches)field.current?.focus();
  return()=>{window.removeEventListener('popstate',back);window.removeEventListener('keydown',key);delete document.documentElement.dataset.lale};
 },[open,close,setOpen]);
 useEffect(()=>{if(request.n&&request.start)start(request.start)
 // Runs once per request; start() reads the newest values itself.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[request.n]);

 /* ---------- What a card says ---------- */
 const list=(value:Partial<Record<Lang,string>>|undefined)=>translated(value as Venue['description'],lang)||Object.values(value||{}).find(Boolean)||'';
 function shown(name:AgentField,value:unknown,v:Venue|null):string{
  if(value===''||value===undefined||value===null)return '—';
  if(name==='alcohol')return w(value?'yes':'no');
  if(name==='bookingType')return t(String(value));
  if(name==='price')return currency(Number(value),v?.currency||'TRY',lang);
  if(name==='discount')return value+'%';
  if(name==='subcategory'){const item=(subcategories[v?.category||'']||[]).find(s=>matchesSubcategory(String(value),s));return item?subcategoryLabel(item,lang):String(value)}
  return String(value);
 }
 function lineOf(op:AgentOp,v:Venue|null):Line{
  const title=op.type==='set'?t(fieldLabels[op.field]):op.type==='status'?t('status'):w('op_'+op.type);
  const money=(n:number)=>currency(n,v?.currency||'TRY',lang);
  const many=(value:object)=>{const n=Object.values(value).filter(Boolean).length;return n>1?' · '+w('langs',{n}):''};
  if(op.type==='create')return {title,after:op.name+' · '+t(op.category)+(op.address?' · '+op.address:'')};
  if(op.type==='set')return {title,...(v?{before:shown(op.field,v[op.field],v)}:{}),after:shown(op.field,op.value,v)};
  if(op.type==='describe')return {title,after:list(op.text)+many(op.text)};
  if(op.type==='menuAdd')return {title,after:list(op.name)+' — '+money(op.price)+many(op.name),...(op.photo?{images:[op.photo]}:{})};
  if(op.type==='menuEdit'){
   const item=v?.services.find(s=>s.id===op.id),old=item?list(item.name):'';
   return {title,...(op.price!==undefined&&item?{before:old+' — '+money(item.price)}:{}),
    after:(op.name&&list(op.name)||old)+(op.price!==undefined?' — '+money(op.price):'')+(op.name?many(op.name):''),...(op.photo?{images:[op.photo]}:{})};
  }
  if(op.type==='menuRemove'){const item=v?.services.find(s=>s.id===op.id);return {title,after:item?list(item.name)+' — '+money(item.price):''}}
  if(op.type==='photosAdd')return {title,after:'+'+op.urls.length,images:op.urls};
  if(op.type==='cover')return {title,after:'',images:[op.url]};
  if(op.type==='branchAdd')return {title,after:[op.label,op.address].filter(Boolean).join(' · ')};
  if(op.type==='status')return {title,...(v?{before:t(v.status)}:{}),after:t(op.value)};
  const point=v?venueLocations(v).find(p=>p.id===op.id):undefined;
  return {title,after:[op.type==='branchEdit'&&op.label||point?.label,op.type==='branchEdit'&&op.address||point?.address].filter(Boolean).join(' · ')};
 }
 function propose(proposal:Proposal,intro?:string,replaces=false){
  const base=proposal.venueId?now.current.venues.find(v=>v.id===proposal.venueId)||null:null;
  if(proposal.venueId&&!base||!canApply(base,proposal.ops)){say({text:w('ai_none'),chips:starters()});return}
  // Amounts in a card use the currency the card itself sets.
  const money=proposal.ops.find(o=>o.type==='set'&&o.field==='currency');
  const view=money&&money.type==='set'?{...(base||{} as Venue),currency:money.value as Venue['currency'],services:base?.services||[]} as Venue:base;
  const lines=proposal.ops.map(op=>lineOf(op,op.type==='set'&&!base?null:view));
  const live=base?.status==='published'&&user?.role!=='admin'&&!proposal.ops.some(o=>o.type==='status'&&o.value==='archived');
  if(replaces)setMessages(m=>{const last=m.findLastIndex(x=>x.card?.status==='open');return m.map((x,i)=>i===last&&x.card?{...x,card:{...x.card,status:'replaced' as const}}:x)});
  say({text:intro||w('check'),card:{proposal,lines,pins:{},status:'open',live,before:base}});
 }
 const patchCard=(id:string,change:Partial<Card>)=>setMessages(m=>m.map(x=>x.id===id&&x.card?{...x,card:{...x.card,...change}}:x));

 const patchMenu=(id:string,change:Partial<MenuCardState>)=>setMessages(m=>m.map(x=>x.id===id&&x.menu?{...x,menu:{...x.menu,...change}}:x));

 /* ---------- Saving, undo ---------- */
 function failed(error:unknown,id:string){
  patchCard(id,{status:'open'});
  say({text:w(error instanceof AgentError&&error.code!=='pin_missing'?'outdated':'save_failed')});
 }
 async function apply(message:Message){
  const card=message.card;
  if(!card||card.status!=='open')return;
  const base=card.proposal.venueId?now.current.venues.find(v=>v.id===card.proposal.venueId)||null:null;
  patchCard(message.id,{status:'saving'});
  try{
   if(card.proposal.venueId&&!base)throw new AgentError('not_found');
   const next=applyOps(base,withPins(card.proposal.ops,card.pins));
   const saved=await mutate('saveVenue',{...next,id:next.id||undefined},true);
   if(!saved)throw new Error('failed');
   const id=String(saved.id||next.id);
   patchCard(message.id,{status:'applied',before:base,savedId:id});
   setActiveId(id);savedNote({...next,id});
  }catch(error){failed(error,message.id)}
 }
 function savedNote(next:Venue,first:Chip[]=[]){
   cheer();
   const result:Venue={...next,status:next.status==='published'&&user?.role!=='admin'?'pending':next.status};
   const tip=venueTips(result).find(x=>!x.done);
   say({text:w(result.status==='draft'?'saved_draft':result.status==='pending'?'saved_pending':'saved')+(tip?'\n'+w('next',{tip:w('tip_'+tip.key)}):''),
    chips:[...first,...(tip?[tipChip(tip.key,!first.length)]:[]),...(first.length?[]:[{label:w('go_menu'),run:()=>start('menu')}]),{label:w('go_tips'),run:()=>start('tips')}].filter((c,i,all)=>all.findIndex(x=>x.label===c.label)===i)});
 }
 async function undo(message:Message){
  const card=message.card||message.menu,current=now.current.venues.find(v=>v.id===card?.savedId);
  if(!card?.before||!current)return;
  const patch=(status:'saving'|'undone'|'applied')=>message.menu?patchMenu(message.id,{status}):patchCard(message.id,{status});
  patch('saving');
  const before=card.before,point=venueLocations(before)[0];
  // Old records without branches keep their single point; saving needs a proper id for it.
  const locations=before.locations?.length?before.locations:[{...point,id:crypto.randomUUID()}];
  const saved=await mutate('saveVenue',{...before,locations,version:current.version},true);
  patch(saved?'undone':'applied');
  if(!saved)say({text:w('save_failed')});
 }

 /* ---------- Scripts ---------- */
 const cancelChip=():Chip=>({label:w('cancel'),run:()=>{setStep(null);setPhotos([]);say({text:w('canceled'),chips:starters()})}});
 const ask=(name:Step['name'],key:string,data:Record<string,string>={},extra:Chip[]=[])=>{setStep({name,data});say({text:w(key),chips:[...extra,cancelChip()]});if(window.matchMedia('(min-width:768px)').matches)field.current?.focus()};
 function starters():Chip[]{
  const v=now.current.venue;
  if(!v)return [{label:w('go_new'),run:()=>start('newVenue'),strong:true}];
  return [{label:w('go_tips'),run:()=>start('tips'),strong:true},{label:w('go_menuPhoto'),run:()=>start('menuPhoto')},...(v.services.length?[{label:w('go_tableQr'),run:()=>start('tableQr')}]:[]),...(['menu','photos','branch','hours'] as const).map(k=>({label:w('go_'+k),run:()=>start(k)})),
   ...(v.status==='draft'?[{label:w('go_publish'),run:()=>start('publish')}]:[]),{label:w('go_new'),run:()=>start('newVenue')}];
 }
 function tipChip(key:TipKey,strong=false):Chip{
  const scripts:Partial<Record<TipKey,AgentButton>>={cover:'photos',gallery:'photos',phone:'phone',menu:'menuPhoto',publish:'publish'};
  const label:Partial<Record<TipKey,string>>={cover:'go_photos',gallery:'go_photos',phone:'go_phone',menu:'go_menuPhoto',publish:'go_publish'};
  const run=()=>{
   if(guest){promptAuth();return}
   const v=now.current.venue;
   const script=scripts[key];
   if(script)start(script);
   else if(!v)start('newVenue');
   else if(key==='description')say({text:w('ask_description')});
   else if(key==='descriptionLangs')void send(w('say_translate_description'));
   else if(key==='menuLangs')void translateMenu(v);
   else if(key==='website')ask('website','ask_website');
   else if(key==='menuPhotos')start('photos');
   else if(key==='location')propose({venueId:v.id,ops:[{type:'branchEdit',id:venueLocations(v)[0].id,move:true}]});
  };
  const name=label[key]?w(label[key]!):w('tip_'+key);
  return {label:name.charAt(0).toLocaleUpperCase(lang)+name.slice(1),run,strong};
 }
 function start(what:AgentButton){
  const v=now.current.venue;
  if(['bookings','reviews','venues','settings','help'].includes(what)){setOpen(false);navigate(what);return}
  if(guest&&what!=='tips'){promptAuth();return}
  setStep(null);
  if(what==='newVenue'||!v){ask('newName','ask_new_name');return}
  if(what==='tips'){
   const missing=venueTips(v).filter(x=>!x.done).slice(0,3);
   say({text:w('score',{n:venueScore(v)})+(missing.length?' '+w('score_next')+'\n'+missing.map(x=>'• '+w('tip_'+x.key)).join('\n'):'\n'+w('score_done')),
    chips:missing.map((x,i)=>tipChip(x.key,i===0)).filter((c,i,all)=>all.findIndex(x=>x.label===c.label)===i)});
  }
  else if(what==='menu')ask('menu','ask_menu',{},[{label:w('go_menuPhoto'),run:()=>start('menuPhoto')}]);
  else if(what==='menuPhoto')say({text:w('ask_menuPhoto'),chips:[{label:w('pick_menuPhoto'),run:()=>menuPicker.current?.click(),strong:true},cancelChip()]});
  else if(what==='tableQr'){if(v.services.length)showQr(v);else say({text:w('qr_need_menu'),chips:[{label:w('go_menuPhoto'),run:()=>start('menuPhoto'),strong:true},{label:w('go_menu'),run:()=>start('menu')}]})}
  else if(what==='hours')ask('hours','ask_hours');
  else if(what==='phone')ask('phone','ask_phone');
  else if(what==='discount')ask('discount','ask_discount');
  else if(what==='branch')ask('branch','ask_branch');
  else if(what==='photos'){if(now.current.photos.length)askPhotos(now.current.photos);else picker.current?.click()}
  else if(what==='publish'){
   if(v.status==='pending'||v.status==='published'){say({text:v.name+' — '+t('status')+': '+t(v.status)});return}
   const missing=venueTips(v).filter(x=>!x.done&&x.key!=='publish').slice(0,3);
   propose({venueId:v.id,ops:[{type:'status',value:'pending'}]},missing.length?w('score',{n:venueScore(v)})+' '+w('score_next')+'\n'+missing.map(x=>'• '+w('tip_'+x.key)).join('\n'):undefined);
  }
 }
 const texts=(value:string)=>({[lang]:value});
 /** Uses a typed answer for the waiting script step; false hands the message to the AI instead. */
 function answer(current:Step,value:string):boolean{
  const v=now.current.venue,single=value.replace(/\s+/g,' ').trim();
  if(/[?？؟]\s*$/.test(value))return false;
  const again=(key:string)=>{say({text:w(key),chips:[cancelChip()]});return true};
  const done=(ops:AgentOp[])=>{setStep(null);if(v)propose({venueId:v.id,ops});return true};
  const set=(name:AgentField,val:string|number):AgentOp=>({type:'set',field:name,value:val});
  switch(current.name){
   case 'menu':{
    const items=parseMenu(value);
    // A longer sentence is for the AI; a bare name just needs its price.
    if(!items)return single.length>60?false:again('bad_menu');
    return done(items.map(i=>({type:'menuAdd',id:crypto.randomUUID(),name:texts(i.name),price:i.price})));
   }
   case 'hours':{const h=parseHours(value);if(!h)return single.length>60?false:again('bad_hours');return done([set('open',h.open),set('close',h.close)])}
   case 'phone':return fieldSchemas.phone.safeParse(single).success?done([set('phone',single)]):again('bad_phone');
   case 'website':{const link=/^https?:/.test(single)?single.replace(/^http:/,'https:'):'https://'+single;return fieldSchemas.website.safeParse(link).success?done([set('website',link)]):again('bad_website')}
   case 'discount':{const n=parsePrice(single.replace(/%/g,''));return n!==null&&n<=90?done([set('discount',n)]):again('bad_discount')}
   case 'branch':if(single.length<2)return again('bad_short');ask('branchAddress','ask_address',{label:single.slice(0,100)});return true;
   case 'branchAddress':if(single.length<4)return again('bad_short');return done([{type:'branchAdd',id:crypto.randomUUID(),label:current.data.label,address:single.slice(0,500)}]);
   case 'newName':if(single.length<2)return again('bad_short');setStep(null);askCategory(single.slice(0,160));return true;
   case 'newDistrict':if(single.length<2)return again('bad_short');ask('newAddress','ask_address',{...current.data,district:single.slice(0,100)});return true;
   case 'newAddress':if(single.length<4)return again('bad_short');ask('newHours','ask_hours',{...current.data,address:single.slice(0,500)});return true;
   case 'newHours':{const h=parseHours(value);if(!h)return again('bad_hours');const data={...current.data,...h};
    ask('newPhone','ask_phone',data,[{label:w('skip'),run:()=>finishNew(data)}]);return true}
   case 'newPhone':if(!fieldSchemas.phone.safeParse(single).success)return again('bad_phone');finishNew({...current.data,phone:single});return true;
  }
 }
 function askCategory(name:string){
  say({text:w('ask_new_category'),chips:[...categories.map(c=>({label:t(c),run:()=>ask('newDistrict','ask_new_district',{name,category:c})})),cancelChip()]});
 }
 function finishNew(d:Record<string,string>){
  setStep(null);
  const province=provinceOf(city)?.name;
  propose({venueId:null,ops:[{type:'create',name:d.name,category:d.category as Venue['category'],address:d.address,locationId:crypto.randomUUID()},
   ...(province&&province!=='İstanbul'?[{type:'set' as const,field:'city' as const,value:province}]:[]),
   {type:'set',field:'district',value:d.district},{type:'set',field:'open',value:d.open},{type:'set',field:'close',value:d.close},
   ...(d.phone?[{type:'set' as const,field:'phone' as const,value:d.phone}]:[])]});
 }

 /* ---------- Photos ---------- */
 function askPhotos(urls:string[]){
  const v=now.current.venue;
  if(!v){start('newVenue');return}
  const use=(ops:AgentOp[])=>{setPhotos([]);propose({venueId:v.id,ops})};
  const dishes=()=>say({text:w('pick_dish'),chips:[...v.services.slice(0,40).map(s=>({label:list(s.name)||'—',run:()=>use([{type:'menuEdit',id:s.id,photo:urls[0]}])})),cancelChip()]});
  say({text:w('photos_where',{n:urls.length}),chips:[{label:w('to_gallery'),run:()=>use([{type:'photosAdd',urls}]),strong:true},
   {label:w('to_cover'),run:()=>use([...(urls.length>1?[{type:'photosAdd' as const,urls:urls.slice(1)}]:[]),{type:'cover',url:urls[0]}])},
   ...(v.services.length&&urls.length===1?[{label:w('to_dish'),run:dishes}]:[]),
   {label:w('go_menuPhoto'),run:()=>{setPhotos([]);void Promise.all(urls.slice(0,MENU_PHOTOS).map(async u=>(await fetch(u)).blob())).then(readMenu).catch(()=>say({text:w('menu_failed'),chips:starters()}))}},cancelChip()]});
 }
 async function pick(e:React.ChangeEvent<HTMLInputElement>){
  const files=Array.from(e.currentTarget.files||[]).slice(0,MAX_PHOTOS-now.current.photos.length);e.currentTarget.value='';
  if(!files.length)return;
  const urls:string[]=[];
  for(let i=0;i<files.length;i++){
   setProgress({n:i+1,total:files.length});
   try{urls.push(await uploadPhoto(files[i]))}catch{}
  }
  setProgress(null);
  if(urls.length<files.length)say({text:w('upload_failed')});
  if(!urls.length)return;
  const all=[...now.current.photos,...urls];
  setPhotos(all);askPhotos(all);
 }

 /* ---------- A menu from photos: read, translate, let the owner check ---------- */
 async function post<T>(path:string,type:string,body:BodyInit):Promise<T>{
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':type},body});
  const data=await response.json() as T&{error?:string};
  if(data.error==='signin_required'){window.location.assign('/api/auth/refresh?return_to=%2Fpartner');throw new Error(data.error)}
  if(!response.ok)throw new Error(data.error||'failed');
  return data;
 }
 async function translateRows(rows:MenuRow[]):Promise<{rows:MenuRow[];untranslated:number}>{
  const batches=translationBatches(rows);
  let done=0,result=rows;
  const queue=[...batches];
  const worker=async()=>{for(let batch=queue.shift();batch;batch=queue.shift()){
   const body=JSON.stringify(batch);
   // One more try after a short pause: the free AI plan refuses bursts of requests.
   for(let attempt=0;attempt<2;attempt++)try{
    const answer=await post<Parameters<typeof withTranslation>[2]>('/api/partner-menu/translate','application/json',body);
    result=withTranslation(result,batch,answer);break;
   }catch{if(!attempt)await new Promise(r=>window.setTimeout(r,4000))}
   done++;setWork(w('menu_translating',{n:Math.min(done+1,batches.length),total:batches.length}));
  }};
  if(batches.length)setWork(w('menu_translating',{n:1,total:batches.length}));
  await Promise.all([worker(),worker()]);
  return {rows:result,untranslated:result.filter(r=>r.keep&&r.name.tr&&!r.name.en).length};
 }
 async function readMenu(files:Blob[]){
  const v=now.current.venue;
  if(!v||!files.length)return;
  setStep(null);setThinking(true);
  const pages:ReadItem[][]=[];
  let unreadable=0,currencyRead:ReadMenu['currency']='',failures=0;
  try{
   for(let i=0;i<files.length;i++){
    setWork(w('menu_reading',{n:i+1,total:files.length}));
    try{
     const photo=await shrink(files[i] as File),menu=await post<ReadMenu>('/api/partner-menu/read',photo.type||'image/jpeg',photo);
     if(menu.isMenu)pages.push(menu.items);
     unreadable+=menu.unreadable;currencyRead=currencyRead||menu.currency;
    }catch{failures++}
   }
   const items=joinItems(pages);
   if(!items.length){say({text:w(failures?'menu_failed':'menu_not_menu'),chips:[{label:w('pick_menuPhoto'),run:()=>menuPicker.current?.click(),strong:true},{label:w('go_menu'),run:()=>start('menu')},cancelChip()]});return}
   const ready=await translateRows(rowsFrom(items));
   say({text:w('menu_ready')+(unreadable?'\n'+w('menu_unreadable',{n:unreadable}):'')+(failures?'\n'+w('upload_failed'):''),
    menu:{venueId:v.id,...ready,currency:currencyRead,replace:false,status:'open',before:null,live:v.status==='published'&&user?.role!=='admin'}});
  }finally{setWork('');setThinking(false)}
 }
 /** A menu that was typed by hand: the same check, only without a photo. */
 async function translateMenu(v:Venue){
  const filled=(value:Venue['description']|undefined)=>Object.fromEntries(Object.entries(value||{}).filter(([,s])=>!!s?.trim()));
  setThinking(true);
  try{
   const ready=await translateRows(v.services.map(s=>({key:s.id,name:filled(s.name),section:filled(s.section),price:s.price,keep:true})));
   say({text:w(ready.untranslated===v.services.length?'ai_off':'menu_ready'),...(ready.untranslated===v.services.length?{chips:starters()}:
    {menu:{venueId:v.id,...ready,currency:'' as const,replace:false,status:'open' as const,before:null,live:v.status==='published'&&user?.role!=='admin'}})});
  }finally{setWork('');setThinking(false)}
 }
 async function translateAgain(message:Message){
  if(!message.menu)return;
  patchMenu(message.id,{status:'translating'});
  try{patchMenu(message.id,{...await translateRows(message.menu.rows),status:'open'})}finally{setWork('')}
 }
 async function applyMenu(message:Message){
  const card=message.menu;
  if(!card||card.status!=='open')return;
  const base=now.current.venues.find(v=>v.id===card.venueId)||null;
  patchMenu(message.id,{status:'saving'});
  try{
   if(!base)throw new AgentError('not_found');
   const next=inPrintedOrder(base,applyOps(base,menuOps(base,card.rows,{replace:card.replace,currency:card.currency})),card.rows);
   const saved=await mutate('saveVenue',{...next,id:next.id},true);
   if(!saved)throw new Error('failed');
   patchMenu(message.id,{status:'applied',before:base,savedId:base.id});
   setActiveId(base.id);savedNote(next,[{label:w('go_tableQr'),run:()=>start('tableQr'),strong:true}]);
  }catch(error){patchMenu(message.id,{status:'open'});say({text:w(error instanceof AgentError?'outdated':'save_failed')})}
 }

 /* ---------- Sending a message ---------- */
 const openCard=()=>now.current.messages.findLast(m=>m.card?.status==='open');
 async function send(raw?:string){
  const value=(raw??text).trim();
  if(!value||thinking)return;
  if(guest){promptAuth();return}
  const attached=now.current.photos,history=now.current.messages.slice(-10).map(m=>({role:m.from==='me'?'user' as const:'assistant' as const,text:plain(m).slice(0,3000)}));
  if(raw===undefined)setText('');
  setMessages(m=>[...m,{id:crypto.randomUUID(),from:'me',text:value,...(attached.length?{photos:attached}:{})}]);
  // A map link or coordinates place (or correct) the pin of the waiting card.
  const waiting=openCard(),pinned=waiting?.card?waiting.card.proposal.ops.flatMap((op,i)=>needsPin(op)?[i]:[]):[];
  const pin=pinned.find(i=>!waiting!.card!.pins[i])??pinned.at(-1);
  if(waiting?.card&&pin!==undefined){
   const point=parsePoint(value);
   if(point==='short'){say({text:w('pin_short')});return}
   if(point){patchCard(waiting.id,{pins:{...waiting.card.pins,[pin]:point}});say({text:w('pin_set')});return}
  }
  const current=now.current.step;
  if(current&&answer(current,value))return;
  setStep(null);setThinking(true);
  try{
   const response=await fetch('/api/partner-assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    message:value.slice(0,3000),venueId:now.current.venue?.id||null,lang,photos:attached,history,
    pending:waiting?plain(waiting).slice(0,2000):''})});
   const data=await response.json() as AgentAnswer&{error?:string};
   if(data.error==='signin_required'){window.location.assign('/api/auth/refresh?return_to=%2Fpartner');return}
   if(data.error==='mfa_required'){window.location.assign('/security?return_to=/partner');return}
   if(!response.ok)throw new Error(data.error||'failed');
   const chips:Chip[]=[...data.buttons.map(b=>({label:buttonLabel(b),run:()=>start(b)})),...data.suggestions.map(s=>({label:s,run:()=>void send(s)}))];
   if(data.proposal){
    if(attached.length&&data.proposal.ops.some(o=>JSON.stringify(o).includes('/api/media/')))setPhotos([]);
    propose(data.proposal,data.reply,data.replacesPending);
    if(data.dropped)say({text:w('ai_part',{n:data.dropped})});
   }else say({text:data.dropped?w('ai_none'):data.reply,chips:chips.length?chips:data.dropped?starters():undefined});
  }catch{
   // Without the AI a plain "name price" message still works.
   const items=now.current.venue?parseMenu(value):null;
   if(items&&now.current.venue)propose({venueId:now.current.venue.id,ops:items.map(i=>({type:'menuAdd',id:crypto.randomUUID(),name:texts(i.name),price:i.price}))});
   else say({text:w('ai_off'),chips:starters()});
  }finally{setThinking(false)}
 }
 const buttonLabel=(b:AgentButton)=>b==='newVenue'?w('go_new'):['bookings','reviews','venues','settings','help'].includes(b)?t(b):w('go_'+b);
 const press=(chip:Chip)=>{setMessages(m=>m.map(x=>x.chips?{...x,chips:undefined}:x));chip.run()};
 const last=messages[messages.length-1];
 const mood=thinking?'thinking':happy?'happy':'idle';
 const welcome=venue||!ready?'hello':'hello_new';
 const chipRow=(chips:Chip[])=><div className="lale-chips">{chips.map((c,i)=><button key={c.label+i} type="button" className={c.strong?'strong':''} disabled={thinking||!!progress} onClick={()=>press(c)}>{c.label}</button>)}</div>;

 if(!open)return <button type="button" className="lale-launcher" onClick={()=>setOpen(true)} aria-label={w('open')}><LaleAvatar size={56}/><span>{w('open')}</span></button>;
 return <section className="lale-panel" role="dialog" aria-label={'Lale · '+w('role')}>
  <header className="lale-head">
   <LaleAvatar size={46} mood={mood}/>
   <span className="lale-title"><b>Lale</b><small>{w('role')}</small></span>
   {messages.length>0&&<button type="button" className="lale-icon" onClick={()=>{setMessages([]);setStep(null);setPhotos([])}} aria-label={w('clear')} title={w('clear')}><Trash2 size={18}/></button>}
   <button type="button" className="lale-icon" onClick={close} aria-label={w('close')} title={w('close')}><X size={22}/></button>
  </header>
  {venues.length>1&&<label className="lale-venue"><span>{w('which')}</span><select className="native-select" value={venue?.id||''} onChange={e=>{setActiveId(e.target.value);setStep(null)}}>{venues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
  <div className="lale-chat" ref={scroller} aria-live="polite">
   {messages.length===0&&<div className="lale-welcome"><LaleAvatar size={112} mood="happy"/><p>{w(welcome)}</p>{ready&&chipRow(starters())}</div>}
   {messages.map(m=><div key={m.id} className={'lale-row '+m.from}>
    {m.text&&<div className="lale-bubble">{m.photos&&<div className="lale-thumbs">{m.photos.map(p=><img key={p} src={p} alt=""/>)}</div>}<p>{m.text}</p></div>}
    {m.card&&<ProposalCard card={m.card} lang={lang} w={w} busy={busy} city={city} venue={m.card.before}
      onPin={(i,p)=>patchCard(m.id,{pins:{...m.card!.pins,[i]:p}})} onGeoFailed={()=>say({text:w('geo_failed')})}
      onApply={()=>void apply(m)} onDiscard={()=>patchCard(m.id,{status:'discarded'})} onUndo={()=>void undo(m)}/>}
    {m.menu&&<MenuReview card={m.menu} lang={lang} t={t} w={w} busy={busy} venue={m.menu.before||venues.find(v=>v.id===m.menu!.venueId)||null}
      onChange={change=>patchMenu(m.id,change)} onApply={()=>void applyMenu(m)} onDiscard={()=>patchMenu(m.id,{status:'discarded'})} onUndo={()=>void undo(m)} onTranslate={()=>void translateAgain(m)}/>}
    {m===last&&m.chips&&chipRow(m.chips)}
   </div>)}
   {progress&&<div className="lale-row lale"><div className="lale-bubble"><p>{w('uploading',progress)}</p></div></div>}
   {work&&<div className="lale-row lale"><div className="lale-bubble" role="status"><p>{work}</p></div></div>}
   {thinking&&<div className="lale-row lale"><div className="lale-bubble lale-typing" role="status"><span className="sr-only">…</span><i/><i/><i/></div></div>}
  </div>
  {photos.length>0&&<div className="lale-attached">{photos.map(p=><span key={p}><img src={p} alt=""/><button type="button" aria-label={t('remove')} onClick={()=>setPhotos(x=>x.filter(u=>u!==p))}><X size={12}/></button></span>)}</div>}
  <form className="lale-composer" onSubmit={e=>{e.preventDefault();void send()}}>
   <input ref={picker} type="file" hidden multiple accept="image/*" onChange={e=>void pick(e)}/>
   <input ref={menuPicker} type="file" hidden multiple accept="image/*" onChange={e=>{const files=Array.from(e.currentTarget.files||[]).slice(0,MENU_PHOTOS);e.currentTarget.value='';setMessages(m=>m.map(x=>x.chips?{...x,chips:undefined}:x));void readMenu(files)}}/>
   <button type="button" className="lale-attach" disabled={!!progress||photos.length>=MAX_PHOTOS} onClick={()=>guest?promptAuth():picker.current?.click()} aria-label={w('attach')} title={w('attach')}><ImagePlus size={20}/></button>
   <textarea ref={field} rows={1} maxLength={3000} value={text} onChange={e=>setText(e.target.value)} placeholder={w('placeholder')} aria-label={w('placeholder')}
    onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia('(min-width:768px)').matches){e.preventDefault();void send()}}}/>
   <button type="submit" className="lale-send" disabled={!text.trim()||thinking} aria-label={w('send')}><Send size={18}/></button>
  </form>
 </section>;
}

type CardProps={card:Card;lang:Lang;w:(key:string,vars?:Record<string,string|number>)=>string;busy:boolean;city:string;venue:Venue|null;
 onPin:(index:number,point:Point)=>void;onGeoFailed:()=>void;onApply:()=>void;onDiscard:()=>void;onUndo:()=>void};
/** The exact list of changes with "Apply"; new map points get their pin right here. */
function ProposalCard({card,lang,w,busy,city,venue,onPin,onGeoFailed,onApply,onDiscard,onUndo}:CardProps){
 const active=card.status==='open'||card.status==='saving';
 const pins=card.proposal.ops.map((op,i)=>needsPin(op)?i:-1).filter(i=>i>=0);
 const placed=pins.every(i=>card.pins[i]);
 return <div className={'lale-card '+card.status}>
  <h3>{w('card')}</h3>
  <ul>{card.lines.map((line,i)=><li key={i}>
   <span className="lale-op">{line.title}</span>
   {line.before&&line.before!=='—'&&<s>{line.before}</s>}
   {line.after&&<b>{line.after}</b>}
   {line.images&&<span className="lale-thumbs">{line.images.map(src=><img key={src} src={src} alt=""/>)}</span>}
   {active&&pins.includes(i)&&<PinPicker lang={lang} w={w} start={startPoint(card.proposal.ops[i],venue,city)} value={card.pins[i]} onPin={p=>onPin(i,p)} onGeoFailed={onGeoFailed}/>}
  </li>)}</ul>
  {active&&card.live&&<p className="lale-note">{w('live_note')}</p>}
  {active?<div className="lale-actions">
    <button type="button" className="button" disabled={card.status==='saving'} onClick={onDiscard}>{w('discard')}</button>
    <button type="button" className="button primary" disabled={!placed||busy||card.status==='saving'} onClick={onApply}>{card.status==='saving'?<Loader2 size={16} className="spin"/>:<Check size={16}/>}{w('apply')}</button>
   </div>
   :<div className="lale-done"><span>{card.status==='applied'&&<Check size={15}/>}{w('st_'+card.status)}</span>
    {card.status==='applied'&&card.before&&<button type="button" className="text-button" disabled={busy} onClick={onUndo}><RotateCcw size={14}/>{w('undo')}</button>}</div>}
 </div>;
}
function startPoint(op:AgentOp,venue:Venue|null,city:string):Point{
 const points=venue?venueLocations(venue):[];
 const own=op.type==='branchEdit'?points.find(p=>p.id===op.id):points[0];
 if(own&&(own.lat||own.lng))return {lat:own.lat,lng:own.lng};
 const province=provinceOf(venue?.city||city);
 return province?{lat:province.lat,lng:province.lng}:{lat:41.0082,lng:28.9784};
}
function PinPicker({lang,w,start,value,onPin,onGeoFailed}:{lang:Lang;w:CardProps['w'];start:Point;value?:Point;onPin:(p:Point)=>void;onGeoFailed:()=>void}){
 // The map opens around the current point; a place from the phone or a pasted link moves the map there.
 const [locating,setLocating]=useState(false);
 const [tapped,setTapped]=useState<Point>();
 const moved=value&&value!==tapped?value:undefined;
 const shown=value||start;
 function here(){
  if(!navigator.geolocation){onGeoFailed();return}
  setLocating(true);
  navigator.geolocation.getCurrentPosition(p=>{setLocating(false);onPin({lat:p.coords.latitude,lng:p.coords.longitude})},()=>{setLocating(false);onGeoFailed()},{enableHighAccuracy:true,timeout:15000});
 }
 return <div className={'lale-pin'+(value?' placed':'')}>
  <p>{value?<><Check size={15}/>{w('pin_set')}</>:w('pin_hint')}</p>
  <VenueGeoMap key={moved?moved.lat+','+moved.lng:'map'} points={value?[{id:'pin',label:w('pin_set'),address:'',...shown}]:[]} activeId="pin" center={start} lang={lang} height={230}
   onPick={p=>{setTapped(p);onPin(p)}}/>
  <button type="button" className="button small" disabled={locating} onClick={here}>{locating?<Loader2 size={15} className="spin"/>:<Crosshair size={15}/>}{w('pin_here')}</button>
  <small>{w('pin_paste')}</small>
 </div>;
}
