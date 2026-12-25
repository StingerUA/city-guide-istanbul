'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Check,ChevronRight,Footprints,Info,LocateFixed,LocateOff,Navigation,Pause,Play,SkipBack,SkipForward,Smartphone} from 'lucide-react';
import {Sheet,SheetContent,SheetDescription,SheetHeader,SheetTitle} from '@/components/ui/sheet';
import {Switch} from '@/components/ui/switch';
import {MediaCredit,mediaCredit} from '@/components/photo-credit';
import VenueGeoMap from '@/components/venue-geo-map';
import type {Lang,Venue} from '@/lib/model';
import {formatDistance} from '@/lib/local-profile';
import {worshipTextLang,worshipTypeKey,type WorshipRoute} from '@/lib/worship';
import {wt} from '@/lib/worship-i18n';
import {wk} from '@/lib/walk-i18n';
import {arrivedAt,metres,walkCover,walkIntro,walkStops,walkingUrl,type WalkPoint} from '@/lib/walks';
import {WalkVoice,loadVoices,pickVoice,voiceSupported,type VoiceStatus} from '@/lib/walk-voice';

type Position=WalkPoint&{accuracy:number};
/** One route as an audio walk: tap a stop to hear it, or start the walk and let each story begin at its place. */
export function AudioWalk({route,venues,lang,onOpen,onClose}:{route:WorshipRoute;venues:Venue[];lang:Lang;onOpen:(v:Venue)=>void;onClose:()=>void}){
 const textLang=worshipTextLang(lang);
 const stops=useMemo(()=>walkStops(route.stops,venues,lang),[route.stops,venues,lang]);
 const [voices,setVoices]=useState<SpeechSynthesisVoice[]|null>(null);
 const [currentId,setCurrentId]=useState(stops[0]?.id||'');
 const [status,setStatus]=useState<VoiceStatus>('idle');const [chunk,setChunk]=useState(0);
 // The opening words belong to no stop.
 const [intro,setIntro]=useState(false);
 const [heard,setHeard]=useState<ReadonlySet<string>>(new Set());
 const [walking,setWalking]=useState(false);const [auto,setAuto]=useState(true);
 const [place,setPlace]=useState<Position|null>(null);const [denied,setDenied]=useState(false);
 const loaded=useRef('');const failed=useRef(false);
 const player=useRef<WalkVoice|null>(null);
 useEffect(()=>{
  const p=new WalkVoice((s,i)=>{setStatus(s);setChunk(i);if(s==='ended')setHeard(h=>new Set(h).add(loaded.current));if(s==='failed')failed.current=true});
  player.current=p;
  let live=true;void loadVoices().then(v=>{if(live)setVoices(v)});
  return()=>{live=false;p.stop();player.current=null};
 },[]);
 // Another language: the story starts over in that language.
 useEffect(()=>{player.current?.stop();loaded.current=''},[textLang]);
 const voice=useMemo(()=>voices?pickVoice(voices,textLang):null,[voices,textLang]);
 // An empty list means the browser does not tell; then we simply try.
 const mute=!voiceSupported()||!!voices?.length&&!voice;
 const langName=useMemo(()=>{try{return new Intl.DisplayNames([lang],{type:'language'}).of(textLang)||textLang}catch{return textLang}},[lang,textLang]);

 const current=stops.find(s=>s.id===currentId)||stops[0],index=stops.indexOf(current);
 const load=useCallback((id:string)=>{
  const stop=stops.find(s=>s.id===id);
  setCurrentId(id);setIntro(false);
  if(stop&&loaded.current!==id){loaded.current=id;player.current?.load(stop.chunks,textLang,voice)}
 },[stops,textLang,voice]);
 const playStop=useCallback((id:string)=>{load(id);if(!mute)player.current?.play()},[load,mute]);
 const toggle=()=>{failed.current=false;if(status==='playing')player.current?.pause();else if(current)playStop(current.id)};
 const go=(step:number)=>{const stop=stops[index+step];if(!stop)return;failed.current=false;if(status==='playing')playStop(stop.id);else load(stop.id)};

 /* ---------- The walk itself: position, screen, stories that start by themselves ---------- */
 useEffect(()=>{
  if(!walking)return;
  if(!navigator.geolocation){setDenied(true);return}
  setDenied(false);
  const id=navigator.geolocation.watchPosition(p=>{setDenied(false);setPlace({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy})},
   e=>{if(e.code===e.PERMISSION_DENIED)setDenied(true)},{enableHighAccuracy:true,maximumAge:5000,timeout:30000});
  return()=>navigator.geolocation.clearWatch(id);
 },[walking]);
 useEffect(()=>{
  if(!walking)return;
  type Lock={release:()=>Promise<void>};
  const api=(navigator as unknown as {wakeLock?:{request:(t:'screen')=>Promise<Lock>}}).wakeLock;
  let lock:Lock|undefined,live=true;
  const hold=()=>{if(document.visibilityState==='visible')void api?.request('screen').then(l=>{if(live)lock=l;else void l.release()}).catch(()=>{})};
  hold();document.addEventListener('visibilitychange',hold);
  return()=>{live=false;document.removeEventListener('visibilitychange',hold);void lock?.release().catch(()=>{})};
 },[walking]);
 useEffect(()=>{
  // Never over a story that is playing or that the walker has paused.
  if(!walking||!auto||mute||!place||status==='playing'||status==='paused'||failed.current)return;
  const next=arrivedAt(place,stops,heard);
  if(next){navigator.vibrate?.(200);playStop(next)}
 },[walking,auto,mute,place,status,stops,heard,playStop]);
 function start(){
  setWalking(true);failed.current=false;
  if(mute||status==='playing')return;
  const first=stops.find(s=>!heard.has(s.id))||stops[0];
  // Without a position nothing would start by itself, so the first story starts now.
  if(!auto||denied||!first.point||!navigator.geolocation){playStop(first.id);return}
  setCurrentId(first.id);setIntro(true);loaded.current='intro';
  player.current?.load(walkIntro(route.name,first.name,lang),textLang,voice);player.current?.play();
 }
 function finish(){setWalking(false);setPlace(null);player.current?.pause()}

 if(!current)return null;
 const hero=(stops.find(s=>s.id===walkCover[route.id])||stops.find(s=>mediaCredit(s.venue.image))||current).venue.image;
 const done=stops.every(s=>heard.has(s.id));
 const pins=stops.flatMap(s=>s.point?[{id:s.id,label:s.name,address:'',
  // The mosque shares the church's point; moved a few metres so both numbers can be seen.
  lat:s.point.lat+(s.venue.lat?0:.00016),lng:s.point.lng-(s.venue.lat?0:.00016)}]:[]);
 return <Sheet open onOpenChange={o=>!o&&onClose()}><SheetContent className="detail-sheet walk-sheet">
  <SheetHeader><SheetTitle className="brand">City Guide</SheetTitle><SheetDescription>{wk('audio',lang)}</SheetDescription></SheetHeader>
  <div className="detail-body">
   <figure className="walk-hero"><img src={hero} alt=""/></figure><MediaCredit url={hero}/>
   <div className="walk-title"><h2>{route.name}</h2><p><Footprints size={16} aria-hidden="true"/>{wt('walk',lang,{n:route.minutes})} · {wt('stops',lang,{n:stops.length})} · {wk('voice',lang,{lang:langName})}</p></div>

   <section className="walk-player" aria-label={wk('audio',lang)}>
    <div className="walk-player-top">
     <button type="button" className="walk-play" disabled={mute} onClick={toggle} aria-label={wk(status==='playing'?'pause':'play',lang)}>{status==='playing'?<Pause size={26} fill="currentColor"/>:<Play size={26} fill="currentColor"/>}</button>
     <p><b>{index+1}. {current.name}</b><span>{wt(worshipTypeKey(current.venue.worship!),lang)}</span></p>
     <span className="walk-skip"><button type="button" disabled={index<1} onClick={()=>go(-1)} aria-label={wk('previous',lang)}><SkipBack size={20}/></button><button type="button" disabled={index>=stops.length-1} onClick={()=>go(1)} aria-label={wk('next',lang)}><SkipForward size={20}/></button></span>
    </div>
    <i className="walk-progress" aria-hidden="true"><i style={{width:(heard.has(current.id)&&status!=='playing'?100:Math.round((status==='idle'||intro?0:chunk)/current.chunks.length*100))+'%'}}/></i>
   </section>
   {mute&&<p className="walk-note warn"><Info size={17} aria-hidden="true"/>{wk('no_voice',lang,{lang:langName})}</p>}
   {status==='failed'&&<p className="walk-note warn" role="alert"><Info size={17} aria-hidden="true"/>{wk('failed',lang)}</p>}
   {done&&<p className="walk-note ok" role="status"><Check size={17} aria-hidden="true"/>{wk('done',lang)}</p>}

   <label className="walk-auto"><span><b>{wk('auto',lang)}</b><small>{walking?denied?<><LocateOff size={14} aria-hidden="true"/>{wk('no_location',lang)}</>:place?<><LocateFixed size={14} aria-hidden="true"/>{wk('me',lang)}</>:<><LocateFixed size={14} aria-hidden="true"/>{wk('locating',lang)}</>:<><Smartphone size={14} aria-hidden="true"/>{wk('screen',lang)}</>}</small></span><Switch checked={auto} onCheckedChange={setAuto}/></label>

   <div className="walk-text" lang={textLang} dir="ltr">{current.chunks.slice(1).map((c,i)=><span key={i} className={status==='playing'&&!intro&&chunk===i+1?'now':''} onClick={mute?undefined:()=>{failed.current=false;load(current.id);player.current?.seek(i+1,true)}}>{c} </span>)}</div>
   <div className="walk-links">
    {current.point&&<a className="button small" href={walkingUrl(current.point)} target="_blank" rel="noreferrer"><Navigation size={16} aria-hidden="true"/>{wk('to_stop',lang)}</a>}
    <button type="button" className="button small" onClick={()=>onOpen(current.venue)}>{wk('card',lang)}<ChevronRight size={16} aria-hidden="true"/></button>
   </div>

   <ol className="walk-stops">{stops.map((s,i)=>{const info=s.venue.worship!,here=s.id===current.id;const away=place&&s.point?metres(place,s.point):null;return <li key={s.id} className={(here?'current ':'')+(heard.has(s.id)?'heard':'')}>
    <button type="button" onClick={()=>{failed.current=false;if(here&&status==='playing')player.current?.pause();else playStop(s.id)}} aria-current={here?'step':undefined}>
     <span className={'worship-stop-dot '+info.group} aria-hidden="true">{heard.has(s.id)?<Check size={15}/>:i+1}</span>
     <span className="walk-stop-name"><b>{s.name}</b><small>{wt(worshipTypeKey(info),lang)}{!s.point&&' · '+wk('no_point',lang)}</small></span>
     <span className={'walk-stop-side '+info.entry}>{away!==null?formatDistance(away/1000,lang):wt('entry_'+info.entry,lang)}</span>
    </button></li>})}</ol>
   <VenueGeoMap points={pins} activeId={current.id} badges={Object.fromEntries(stops.map((s,i)=>[s.id,String(i+1)]))} onSelect={load} lang={lang} height={260}
    marks={place?[{id:'me',kind:'me',label:wk('me',lang),lat:place.lat,lng:place.lng}]:undefined}/>
   <p className="walk-note"><Info size={17} aria-hidden="true"/>{wk('respect',lang)}</p>
  </div>
  <div className="detail-bottom walk-bottom">{walking?<button type="button" className="button" onClick={finish}>{wk('stop',lang)}</button>
   :<button type="button" className="button primary" onClick={start}><Footprints size={18} aria-hidden="true"/>{wk('start',lang)}</button>}</div>
 </SheetContent></Sheet>;
}
