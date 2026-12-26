'use client';
import React,{useCallback,useDeferredValue,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpDown,BedDouble,ChevronLeft,ChevronRight,Copy,ExternalLink,Loader2,LocateFixed,MapPin,Maximize2,MessageCircle,Phone,Plane,Play,RefreshCw,Search,Volume2,X} from 'lucide-react';
import {toast} from 'sonner';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {DriverSheet,hotelAddress} from '@/components/driver-card';
import VenueGeoMap from '@/components/venue-geo-map';
import type {HotelCard} from '@/lib/hotels';
import {distanceKm} from '@/lib/local-profile';
import {searchText,type Lang,type Venue} from '@/lib/model';
import {clock,decimal,duration,intlTag,nt} from '@/lib/now-i18n';
import {DRIVER_PHRASE,qt} from '@/lib/qr-i18n';
import {loadRoads,type Drive} from '@/lib/road-network';
import {COMPLAINTS,COMPLAINT_WHATSAPP,complaintText,DEFAULT_TARIFF,PLATE,plate,TARIFF_SOURCE,TAXI_POINTS,TAXI_TYPES,pointName,taxiPoint,taxiPrice,tollOf,type Complaint,type TaxiPlace,type TaxiTariff,type TaxiType} from '@/lib/taxi';
import {METER_PHRASE,tx,type TaxiWord} from '@/lib/taxi-i18n';
import {loadVoices,pickVoice,voiceSupported} from '@/lib/walk-voice';

type Point={lat:number;lng:number};
type Props={lang:Lang;guest:boolean;promptAuth:()=>void;venues:Venue[];here:Point|null;locate:()=>Promise<boolean>;hotel:HotelCard|null;/** Opened with "Back to the hotel". */toHotel?:boolean;onBack:()=>void;guestActions:React.ReactNode};

const hotelPlace=(h:HotelCard):TaxiPlace=>({id:'hotel',name:h.name,driver:h.name+'\n'+hotelAddress(h),detail:hotelAddress(h),lat:h.lat,lng:h.lng});
const venuePlace=(v:Venue):TaxiPlace=>{const tr=v.place?.nameTr||v.worship?.nameTr||v.name;return {id:v.id,name:v.name,driver:tr+'\n'+(v.address||v.district),detail:v.district,lat:v.lat,lng:v.lng}};
const mePlace=(p:Point,lang:Lang):TaxiPlace=>({id:'me',name:tx('me',lang),driver:'',detail:'',...p});
const lira=(v:number,lang:Lang,digits=0)=>decimal(v,lang,digits)+' ₺';
function kilometres(a:number,b:number,lang:Lang){
 const f=new Intl.NumberFormat(intlTag(lang),{style:'unit',unit:'kilometer',maximumFractionDigits:b<20?1:0}) as Intl.NumberFormat&{formatRange?:(a:number,b:number)=>string};
 const round=(v:number)=>b<20?Math.round(v*10)/10:Math.round(v);
 return round(a)===round(b)||!f.formatRange?f.format(b):f.formatRange(a,b);
}

/** Fair taxi: what the meter should show between two points, words for the driver, and where to complain. */
export function TaxiPage({lang,guest,promptAuth,venues,here,locate,hotel,toHotel,onBack,guestActions}:Props){
 const [from,setFrom]=useState<TaxiPlace>(()=>guest?taxiPoint('sultanahmet',lang):here?mePlace(here,lang):hotel&&!toHotel?hotelPlace(hotel):taxiPoint('sultanahmet',lang));
 const [to,setTo]=useState<TaxiPlace>(()=>!guest&&hotel&&(toHotel||here)?hotelPlace(hotel):taxiPoint('taksim',lang));
 const [type,setType]=useState<TaxiType>('yellow'),[picking,setPicking]=useState<'from'|'to'|null>(null),[big,setBig]=useState(false),[complaint,setComplaint]=useState(false);
 const [tariff,setTariff]=useState<TaxiTariff>(DEFAULT_TARIFF);
 useEffect(()=>{const c=new AbortController();fetch('/api/taxi',{signal:c.signal}).then(r=>r.ok?r.json():null).then(t=>{if(t)setTariff(t as TaxiTariff)}).catch(()=>{});return()=>c.abort()},[]);
 // A visitor who allowed the location a moment later starts from where they stand.
 const touched=useRef(false);
 useEffect(()=>{if(!guest&&here&&!touched.current&&from.id!=='me')setFrom(mePlace(here,lang))},[here]);

 const [way,setWay]=useState<{key:string;drive:Drive|null;tunnel:Drive|null}|{key:string;error:true}|null>(null),[again,setAgain]=useState(0);
 const key=[from.lat,from.lng,to.lat,to.lng].map(v=>v.toFixed(5)).join();
 useEffect(()=>{
  let live=true;
  loadRoads().then(net=>{
   if(!live)return;
   // Over the bridge by default; the tunnel is a choice of its own, with its own toll.
   const drive=net.drive(from,to,['avrasya']),under=drive?.crossing?net.drive(from,to,['bridge15','fsm','yss']):null;
   setWay({key,drive,tunnel:drive&&under&&under.km<drive.km*1.1?under:null});
  }).catch(()=>{if(live)setWay({key,error:true})});
  return()=>{live=false};
 },[key,again]);
 const ready=way?.key===key?way:null,drive=ready&&'drive' in ready?ready.drive:null;
 const [when,setWhen]=useState(()=>new Date());
 useEffect(()=>{const id=window.setInterval(()=>setWhen(new Date()),120000);return()=>window.clearInterval(id)},[]);
 const price=drive&&taxiPrice(drive.km,tariff.rates[type],when),toll=drive&&tollOf(drive.crossing,tariff,when),under=ready&&'drive' in ready?ready.tunnel:null,tunnel=under&&tollOf('avrasya',tariff,when),underPrice=under&&taxiPrice(under.km,tariff.rates[type],when);
 const near=distanceKm(from,to)<.35,rate=tariff.rates[type];

 const [speaking,setSpeaking]=useState(false);
 async function speak(){
  if(!voiceSupported()){toast.info(tx('no_voice',lang));return}
  setSpeaking(true);
  try{
   const voice=pickVoice(await loadVoices(),'tr');
   if(!voice){toast.info(tx('no_voice',lang));setSpeaking(false);return}
   const u=new SpeechSynthesisUtterance(METER_PHRASE);u.voice=voice;u.lang=voice.lang;u.rate=.9;u.onend=u.onerror=()=>setSpeaking(false);
   speechSynthesis.cancel();speechSynthesis.speak(u);window.setTimeout(()=>setSpeaking(false),6000);
  }catch{setSpeaking(false)}
 }
 useEffect(()=>()=>{if(voiceSupported())speechSynthesis.cancel()},[]);
 const closeBig=useCallback(()=>setBig(false),[]);
 const choose=(which:'from'|'to')=>guest?promptAuth():setPicking(which);
 const date=new Intl.DateTimeFormat(intlTag(lang),{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(tariff.from+'T00:00:00Z')).replace(/\sг\.$/,' года');

 return <div className="taxi-page">
  <header className="taxi-bar"><button type="button" onClick={onBack} aria-label={nt('back',lang)}><ChevronLeft size={24}/></button><h1>{tx('title',lang)}</h1></header>
  <div className="taxi-main">
   <div className="taxi-route">
    <button type="button" onClick={()=>choose('from')}><i className="taxi-start" aria-hidden="true"/><span><small>{tx('from',lang)}</small><b>{from.name}</b></span></button>
    <button type="button" onClick={()=>choose('to')}><i className="taxi-end" aria-hidden="true"/><span><small>{tx('to',lang)}</small><b>{to.name}</b></span></button>
    <button type="button" className="taxi-swap" onClick={()=>{if(guest){promptAuth();return}touched.current=true;setFrom(to);setTo(from)}} aria-label={tx('swap',lang)} title={tx('swap',lang)}><ArrowUpDown size={19}/></button>
   </div>
   {guest&&<div className="taxi-sample" role="note"><p>{tx('sample',lang)}</p>{guestActions}</div>}
   <div className="taxi-types" role="group" aria-label={tx('kind',lang)}>{TAXI_TYPES.map(k=><button type="button" key={k} aria-pressed={type===k} onClick={()=>setType(k)}><i className={'taxi-dot '+k} aria-hidden="true"/>{tx(k,lang)}</button>)}</div>
   <section className="taxi-price" aria-live="polite">
    {near?<p className="taxi-state">{tx('close',lang)}</p>:!ready?<p className="taxi-state"><Loader2 size={18} className="spin" aria-hidden="true"/>{tx('counting',lang)}</p>
     :'error' in ready?<div className="taxi-state"><p>{tx('failed',lang)}</p><button type="button" className="button small" onClick={()=>{setWay(null);setAgain(n=>n+1)}}><RefreshCw size={15}/>{tx('retry',lang)}</button></div>
     :!drive||!price?<p className="taxi-state">{tx('outside',lang)}</p>:<>
      <h2>{tx('meter_shows',lang)}</h2>
      <p className="taxi-sum" dir="ltr">{price.low===price.high?decimal(price.low,lang,0):decimal(price.low,lang,0)+'–'+decimal(price.high,lang,0)} ₺</p>
      <small>{tx('for_now',lang)}, {clock(when.getTime(),lang)}</small>
      <dl>
       <div><dt>{tx('opening',lang)}</dt><dd>{lira(rate.open,lang,2)}</dd></div>
       <div><dt>{tx('road',lang,{k:kilometres(price.kmLow,price.kmHigh,lang)})}</dt><dd>{tx('per_km',lang,{v:lira(rate.km,lang,2)})}</dd></div>
       <div><dt>{tx('traffic',lang,{m:duration(price.slow,lang,'short')})}</dt><dd>{tx('per_min',lang,{v:lira(rate.hour/60,lang,2)})}</dd></div>
       {toll&&<div className="taxi-toll"><dt>{tx(toll.crossing,lang)}</dt><dd>{toll.amount===null?tx('toll_add',lang):'+'+lira(toll.amount,lang,0)}</dd></div>}
      </dl>
      {price.minimum&&<p className="taxi-note">{tx('minimum',lang,{v:lira(rate.min,lang,0)})}</p>}
      {toll&&<p className="taxi-note">{tx('toll_note',lang)}</p>}
      {drive.tollRoad&&<p className="taxi-note">{tx('toll_road',lang)}</p>}
      {tunnel?.amount!=null&&underPrice&&<p className="taxi-note">{tx('tunnel_note',lang,{a:decimal(underPrice.low,lang,0)+'–'+lira(underPrice.high,lang),v:lira(tunnel.amount,lang,0)})}</p>}
     </>}
   </section>
  </div>
  <div className="taxi-side">
   <section className="taxi-driver">
    <h2>{tx('show_driver',lang)}</h2>
    <p className="taxi-phrase" lang="tr" dir="ltr">{METER_PHRASE}</p>
    {lang!=='tr'&&<p className="taxi-meaning">{tx('meter_meaning',lang)}</p>}
    <div><button type="button" className="solid" onClick={()=>setBig(true)}><Maximize2 size={18} aria-hidden="true"/>{qt('driver_big',lang)}</button><button type="button" onClick={()=>void speak()} disabled={speaking}>{speaking?<Loader2 size={18} className="spin"/>:<Volume2 size={18} aria-hidden="true"/>}{tx('speak',lang)}</button></div>
   </section>
   {tariff.video&&<a className="taxi-video" href={tariff.video} target="_blank" rel="noreferrer"><i aria-hidden="true"><Play size={22} fill="currentColor"/></i><b>{tx('video',lang)}</b><ExternalLink size={16} aria-hidden="true"/></a>}
   <button type="button" className="button taxi-complain" onClick={()=>setComplaint(true)}><MessageCircle size={18} aria-hidden="true"/>{tx('complain',lang)}</button>
   <p className="taxi-foot">{tx('tariff',lang,{d:date})} <a href={TARIFF_SOURCE} target="_blank" rel="noreferrer">{tx('source',lang)}</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></p>
  </div>
  {picking&&<PlacePicker title={tx(picking,lang)} lang={lang} venues={venues} here={here} locate={locate} hotel={hotel} start={picking==='from'?from:to} onClose={()=>setPicking(null)} onPick={p=>{touched.current=true;(picking==='from'?setFrom:setTo)(p);setPicking(null)}}/>}
  {big&&<DriverSheet label={tx('show_driver',lang)} meaning={lang==='tr'?undefined:to.driver?[qt('driver_meaning',lang),tx('meter_meaning',lang)].map(x=>/[.?!。？！؟]$/.test(x)?x:x+'.').join(' '):tx('meter_meaning',lang)} lang={lang} onClose={closeBig}>
   {to.driver&&<><p className="driver-phrase">{DRIVER_PHRASE}</p><p className="driver-hotel taxi-to">{to.driver.split('\n')[0]}</p>{to.driver.includes('\n')&&<p className="driver-address">{to.driver.split('\n')[1]}</p>}</>}
   <p className={to.driver?'driver-address taxi-please':'driver-hotel'}>{METER_PHRASE}</p>
  </DriverSheet>}
  {complaint&&<ComplaintDialog lang={lang} from={from} to={to} onClose={()=>setComplaint(false)}/>}
 </div>;
}

function PlacePicker({title,lang,venues,here,locate,hotel,start,onPick,onClose}:{title:string;lang:Lang;venues:Venue[];here:Point|null;locate:()=>Promise<boolean>;hotel:HotelCard|null;start:TaxiPlace;onPick:(p:TaxiPlace)=>void;onClose:()=>void}){
 const [q,setQ]=useState(''),query=searchText(useDeferredValue(q)).trim(),[map,setMap]=useState(false),[pin,setPin]=useState<Point|null>(null),[finding,setFinding]=useState(false),wants=useRef(false);
 useEffect(()=>{if(wants.current&&here){wants.current=false;onPick(mePlace(here,lang))}},[here]);
 async function me(){
  if(here){onPick(mePlace(here,lang));return}
  setFinding(true);wants.current=true;
  if(!await locate()){wants.current=false;toast.info(nt('locate_failed',lang))}
  setFinding(false);
 }
 const points=TAXI_POINTS.filter(p=>!query||searchText([p.name,p.ru,p.en,p.detail].join(' ')).includes(query));
 const places=useMemo(()=>query.length<2?[]:venues.filter(v=>v.status==='published'&&!v.isDemo&&(v.lat||v.lng)&&searchText([v.name,v.place?.nameTr||v.worship?.nameTr||'',v.district].join(' ')).includes(query)).slice(0,30),[query,venues]);
 const row=(icon:React.ReactNode,name:string,detail:string,pick:()=>void,id:string)=><button type="button" key={id} className="taxi-place" onClick={pick}><i aria-hidden="true">{icon}</i><span><b>{name}</b>{detail&&<small>{detail}</small>}</span></button>;
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="taxi-picker">
  <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="sr-only">{tx('search',lang)}</DialogDescription></DialogHeader>
  {map?<div className="taxi-map"><p>{tx('map_hint',lang)}</p>
    <VenueGeoMap points={pin?[{id:'pin',label:tx('point',lang),address:'',...pin}]:[]} activeId="pin" center={{lat:start.lat,lng:start.lng}} lang={lang} height={Math.min(420,Math.round(window.innerHeight*.5))} wheelZoom onPick={setPin}/>
    <div className="taxi-map-actions"><button type="button" className="button" onClick={()=>setMap(false)}>{nt('back',lang)}</button><button type="button" className="button primary" disabled={!pin} onClick={()=>pin&&onPick({id:'pin',name:tx('point',lang),driver:'',detail:'',...pin})}>{tx('use_point',lang)}</button></div></div>
  :<><label className="taxi-search"><Search size={19} aria-hidden="true"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder={tx('search',lang)} aria-label={tx('search',lang)} enterKeyHint="search"/>{q&&<button type="button" onClick={()=>setQ('')} aria-label={qt('close',lang)}><X size={17}/></button>}</label>
   <div className="taxi-places">
    {!query&&<>{row(finding?<Loader2 size={20} className="spin"/>:<LocateFixed size={20}/>,tx('me',lang),'',()=>void me(),'me')}{hotel&&row(<BedDouble size={20}/>,hotel.name,qt('strip_hotel',lang),()=>onPick(hotelPlace(hotel)),'hotel')}{row(<MapPin size={20}/>,tx('on_map',lang),'',()=>setMap(true),'map')}</>}
    {(['airport','europe','asia'] as const).map(group=>{const list=points.filter(p=>p.group===group);return list.length>0&&<section key={group}><h3>{tx(group,lang)}</h3>{list.map(p=>row(group==='airport'?<Plane size={19}/>:<MapPin size={19}/>,pointName(p,lang),lang==='tr'?p.detail:p.name,()=>onPick(taxiPoint(p.id,lang)),p.id))}</section>})}
    {places.length>0&&<section><h3>{tx('places',lang)}</h3>{places.map(v=>row(<MapPin size={19}/>,v.name,v.district,()=>onPick(venuePlace(v)),v.id))}</section>}
    {query&&!points.length&&!places.length&&<div className="taxi-none"><p>{tx('none',lang)}</p><button type="button" className="button" onClick={()=>setMap(true)}><MapPin size={17}/>{tx('on_map',lang)}</button></div>}
   </div></>}
 </DialogContent></Dialog>;
}

/** Writes the complaint in Turkish on the phone itself; the rider sends it. Nothing is stored or sent by us. */
function ComplaintDialog({lang,from,to,onClose}:{lang:Lang;from:TaxiPlace;to:TaxiPlace;onClose:()=>void}){
 const [number,setNumber]=useState(''),[reasons,setReasons]=useState<Complaint[]>([]),[paid,setPaid]=useState(''),[note,setNote]=useState('');
 const [when]=useState(()=>new Date()),clean=plate(number),ok=PLATE.test(clean);
 const turkish=(p:TaxiPlace)=>p.driver.split('\n')[0]||(p.lat.toFixed(5)+', '+p.lng.toFixed(5));
 const text=complaintText({plate:clean||'34 …',reasons,when:new Intl.DateTimeFormat('tr',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Istanbul'}).format(when),from:turkish(from),to:turkish(to),paid:paid.trim(),note:note.trim()});
 const complete=ok&&(reasons.length>0||note.trim().length>3);
 async function copy(){try{await navigator.clipboard.writeText(text);toast.success(tx('copied',lang))}catch{toast.info(text)}}
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="taxi-complaint">
  <DialogHeader><DialogTitle>{tx('complain',lang)}</DialogTitle><DialogDescription>{tx('complain_text',lang)}</DialogDescription></DialogHeader>
  <div className="taxi-form">
   <label className="field"><span>{tx('plate',lang)}</span><input dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={14} placeholder="34 TCA 12" value={number} onChange={e=>setNumber(e.target.value.toLocaleUpperCase('tr'))} aria-invalid={number.length>4&&!ok}/>{number.length>4&&!ok&&<small>{tx('plate_wrong',lang)}</small>}</label>
   <fieldset><legend>{tx('what',lang)}</legend><div className="taxi-reasons">{COMPLAINTS.map(r=><button type="button" key={r} aria-pressed={reasons.includes(r)} onClick={()=>setReasons(l=>l.includes(r)?l.filter(x=>x!==r):[...l,r])}>{tx(('r_'+r) as TaxiWord,lang)}</button>)}</div></fieldset>
   <div className="taxi-form-pair"><label className="field"><span>{tx('paid',lang)}</span><input dir="ltr" inputMode="decimal" maxLength={8} value={paid} onChange={e=>setPaid(e.target.value.replace(/[^\d.,]/g,''))}/></label><label className="field"><span>{tx('note',lang)}</span><input maxLength={200} value={note} onChange={e=>setNote(e.target.value)}/></label></div>
   <details><summary>{tx('message',lang)}<ChevronRight size={16} aria-hidden="true"/></summary><pre lang="tr" dir="ltr">{text}</pre></details>
  </div>
  <div className="taxi-send">
   <a className={'button primary'+(complete?'':' off')} aria-disabled={!complete} href={complete?'https://wa.me/'+COMPLAINT_WHATSAPP+'?text='+encodeURIComponent(text):undefined} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true"/>{tx('send',lang)}</a>
   <button type="button" className="button" disabled={!complete} onClick={()=>void copy()}><Copy size={17} aria-hidden="true"/>{tx('copy',lang)}</button>
   <a className="button" href="tel:153"><Phone size={17} aria-hidden="true"/>{tx('call',lang)}</a>
  </div>
 </DialogContent></Dialog>;
}
