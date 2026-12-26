'use client';
import React,{useEffect,useMemo,useState} from 'react';
import {Camera,LocateFixed,Loader2,MapPin,RefreshCw} from 'lucide-react';
import {advise,headline,type Advice} from '@/lib/advice';
import {mediaCredit} from '@/components/photo-credit';
import {distanceKm} from '@/lib/local-profile';
import type {Lang,Venue} from '@/lib/model';
import {clock,duration,nt} from '@/lib/now-i18n';
import {local,type Forecast} from '@/lib/weather-forecast';

/** The minute that is running now; null on the server and in the first frame, so both draw the same. */
export function useNow(){
 const [now,setNow]=useState<Date|null>(null);
 useEffect(()=>{
  const tick=()=>setNow(new Date());tick();
  const id=window.setInterval(tick,30000);document.addEventListener('visibilitychange',tick);
  return()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',tick)};
 },[]);
 return now;
}
/** "Sultanahmet / Fatih" → "Sultanahmet", taken from the nearest place of the guide. */
export function areaOf(here:{lat:number;lng:number}|null,venues:Venue[]){
 if(!here)return '';
 let best='',near=1.5;
 for(const v of venues)if((v.lat||v.lng)&&v.district){const km=distanceKm(here,v);if(km<near){near=km;best=v.district}}
 return best.split(/\s*[/–]\s*/)[0];
}
/** Over the bridge: minutes to the sunset while it matters, otherwise a greeting; below it the time and the place. */
export function NowHeadline({lang,name,place}:{lang:Lang;name:string;place:string}){
 const now=useNow();
 if(!now)return <div className="now-headline" aria-hidden="true"/>;
 const h=headline(now);
 return <div className="now-headline"><h1>{h.kind==='sunset'||h.kind==='sunrise'?nt(h.kind==='sunset'?'sunset_in':'sunrise_in',lang,{d:duration(h.minutes,lang)}):nt(h.kind==='night'?'evening':h.kind,lang)+(name?', '+name:'')}</h1>
  <p>{nt('clock',lang,{t:clock(now.getTime(),lang)})} · {place}</p></div>;
}

type Props={lang:Lang;venues:Venue[];forecast:Forecast|null;/** The forecast has not arrived yet: wait a moment instead of changing the ideas under the finger. */waiting:boolean;here:{lat:number;lng:number}|null;near:{lat:number;lng:number}|null;interests:string[];guest:boolean;sample:string;onOpen:(v:Venue)=>void;locate:()=>Promise<boolean>;onLocateFailed:()=>void};
/** Three ideas for this hour. */
export function NowIdeas({lang,venues,forecast,waiting,here,near,interests,guest,sample,onOpen,locate,onLocateFailed}:Props){
 const now=useNow(),[turn,setTurn]=useState(0),[finding,setFinding]=useState(false),[patience,setPatience]=useState(true);
 useEffect(()=>{const id=window.setTimeout(()=>setPatience(false),2500);return()=>window.clearTimeout(id)},[]);
 // The ideas change with the quarter of an hour, not with every tick.
 const quarter=now?Math.floor(now.getTime()/900000):0;
 const ideas=useMemo(()=>quarter?advise({venues,now:new Date(Math.max(quarter*900000,Date.now()-900000)),forecast,near,interests,turn}):[],[venues,quarter,forecast,near?.lat,near?.lng,interests.join(),turn]);
 const night=!!now&&(local(now.getTime()).hour>=22||local(now.getTime()).hour<6);
 if(!now||waiting&&patience)return <section className="now-ideas" aria-busy="true"><h2>{nt(night?'ideas_morning':'ideas',lang)}</h2><div className="now-cards"><div className="now-main ghost"/><div className="now-small ghost"/><div className="now-small ghost"/></div></section>;
 if(!ideas.length)return null;
 async function find(){setFinding(true);if(!await locate())onLocateFailed();setFinding(false)}
 const [first,...rest]=ideas,authors=[...new Set(ideas.map(a=>mediaCredit(a.venue.image)?.author).filter(Boolean))];
 return <section className="now-ideas" aria-label={nt(night?'ideas_morning':'ideas',lang)}>
  <div className="now-head"><h2>{nt(night?'ideas_morning':'ideas',lang)}</h2><button type="button" onClick={()=>setTurn(n=>n+1)}><RefreshCw size={15} aria-hidden="true"/>{nt('more',lang)}</button></div>
  <div className="now-cards" key={turn}><Idea a={first} main lang={lang} forecast={forecast} here={here} sample={sample} onOpen={onOpen}/>{rest.map(a=><Idea key={a.venue.id} a={a} lang={lang} forecast={forecast} here={here} sample={sample} onOpen={onOpen}/>)}</div>
  {!here&&!guest&&<button type="button" className="now-locate" onClick={()=>void find()} disabled={finding}>{finding?<Loader2 size={17} className="spin"/>:<LocateFixed size={17} aria-hidden="true"/>}{nt('locate',lang)}</button>}
  {authors.length>0&&<p className="now-credit"><Camera size={12} aria-hidden="true"/>{authors.join(', ')}, Wikimedia Commons</p>}
 </section>;
}
function reasonText(a:Advice,lang:Lang,forecast:Forecast|null,here:boolean){
 const snow=(t:number)=>/snow|sleet/.test(forecast?.hours.find(h=>h.t===t)?.symbol||'');
 if(a.reason==='rain_now')return nt(/snow|sleet/.test(forecast?.symbol||'')?'snow_now':'rain_now',lang);
 if(a.reason==='rain_later'&&a.at)return nt(snow(a.at)?'snow_later':'rain_later',lang,{t:clock(a.at,lang)});
 if(a.reason==='evening')return nt('for_evening',lang);
 if(a.reason==='near')return nt(here?'near':'near_hotel',lang);
 return nt(a.reason as 'today',lang);
}
function Idea({a,main=false,lang,forecast,here,sample,onOpen}:{a:Advice;main?:boolean;lang:Lang;forecast:Forecast|null;here:{lat:number;lng:number}|null;sample:string;onOpen:(v:Venue)=>void}){
 const v=a.venue,entry=v.place?.entry;
 const facts=[a.walk!==undefined?(a.walk<=45?nt('on_foot',lang,{d:duration(a.walk,lang)}):new Intl.NumberFormat(lang==='zh'?'zh-CN':lang==='ar'?'ar-u-nu-latn':lang,{style:'unit',unit:'kilometer',maximumFractionDigits:0}).format((a.km||0)*1.3)):v.district.split(/\s*[/–]\s*/)[0],entry==='free'?nt('free',lang):entry==='ticket'?nt('ticket',lang):''].filter(Boolean).join(', ');
 return <button type="button" className={main?'now-main':'now-small'} onClick={()=>onOpen(v)}>
  <span className="now-photo">{v.image?<img src={v.image} alt="" loading={main?'eager':'lazy'} decoding="async"/>:<MapPin aria-hidden="true"/>}{v.isDemo&&<em>{sample}</em>}</span>
  <span className="now-text"><small>{reasonText(a,lang,forecast,!!here)}</small><b>{v.name}</b><span>{facts}</span></span></button>;
}
