'use client';
import React,{useEffect,useRef,useState} from 'react';
import {ChevronDown,ChevronLeft,Cloud,Droplet,Droplets,Gauge,Loader2,Moon,RefreshCw,Sun,Sunrise,Sunset,Umbrella,Wind} from 'lucide-react';
import type {ForecastState} from '@/components/use-forecast';
import {WeatherScene} from '@/components/weather-scene';
import {WxIcon} from '@/components/wx-icon';
import type {Lang} from '@/lib/model';
import {clock,decimal,degrees,duration,intlTag,millimetres,nt,percent,type NowWord} from '@/lib/now-i18n';
import {dayPhase,sunTimes} from '@/lib/sun-time';
import {weatherEffect,type WeatherEffect} from '@/lib/weather-effect';
import {local,rainTurn,wet,type Forecast,type WeatherDay} from '@/lib/weather-forecast';
import {moonPhase} from '@/lib/weather-gl';
import {LANDMARKS,takeLandmark} from '@/lib/landmarks';

type City={slug:string;name:string;lat:number;lng:number};
export function conditionKey(e:WeatherEffect):NowWord{
 if(e.thunder)return 'c_thunder';
 if(e.precip==='rain')return ('c_rain_'+(e.intensity||1)) as NowWord;
 if(e.precip==='snow')return ('c_snow_'+(e.intensity||1)) as NowWord;
 if(e.precip==='sleet')return 'c_sleet';
 return e.sky==='overcast'?'c_cloudy':('c_'+e.sky) as NowWord;
}
const snowy=(symbol:string)=>/snow|sleet/.test(symbol);
/** One line that says what matters: when the rain comes or goes. */
export function outlook(f:Forecast,now:number,lang:Lang){
 const turn=rainTurn(f,now),at=turn.at===null?null:f.hours.find(h=>h.t===turn.at),snow=snowy(turn.now?f.symbol:at?.symbol||''),t=turn.at===null?'':clock(turn.at,lang);
 if(turn.now)return turn.at===null?nt(snow?'snow_long':'rain_long',lang):nt(snow?'snow_stop':'rain_stop',lang,{t});
 return turn.at===null?nt('dry',lang):nt(snow?'snow_start':'rain_start',lang,{t});
}
/** From cold blue to hot red, the same scale for every city and season. */
const WARMTH:[number,string][]=[[-10,'#8FA8FF'],[0,'#7CB8FF'],[8,'#79D3EE'],[15,'#8FE0B0'],[21,'#D9E36F'],[27,'#FFC64A'],[33,'#FF8F45'],[40,'#FF5A48']];
const warmth=(t:number)=>{const i=WARMTH.findIndex(([v])=>v>=t);if(i<=0)return WARMTH[i<0?WARMTH.length-1:0][1];const [a,ca]=WARMTH[i-1],[b,cb]=WARMTH[i];return `color-mix(in srgb,${cb} ${Math.round((t-a)/(b-a)*100)}%,${ca})`};

/** The weather on the whole screen: Hagia Sophia under the real sky, the next two days by the hour, the week and every figure. */
export function WeatherPage({lang,name,cities,setCity,lat,lng,state,onBack,retryLabel,failedLabel,cityLabel}:{lang:Lang;name:string;cities:City[];setCity:(v:string)=>void;lat:number;lng:number;state:ForecastState;onBack:()=>void;retryLabel:string;failedLabel:string;cityLabel:string}){
 const [now,setNow]=useState(()=>Date.now());
 const [landmark,setLandmark]=useState(LANDMARKS[0]);useEffect(()=>setLandmark(takeLandmark()),[]);
 useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),60000);return()=>window.clearInterval(id)},[]);
 const {forecast:f,failed,retry}=state,phase=dayPhase(new Date(now)),effect=f?weatherEffect(f.symbol):null,today=f?.days[0];
 const grey=!!effect&&(effect.precip!=='none'||effect.thunder||['cloudy','overcast','fog'].includes(effect.sky));
 return <div className="wxp" data-phase={phase} data-grey={grey?'':undefined}>
  <div className="wxp-sky"><WeatherScene key={landmark.id} phase={phase} effect={effect} landmark={landmark}/></div>
  <header className="wxp-bar"><button type="button" onClick={onBack} aria-label={nt('back',lang)}><ChevronLeft size={26}/></button>
   {cities.length>1?<label className="wxp-city"><span className="sr-only">{cityLabel}</span><select value={name} onChange={e=>setCity(e.target.value)}>{cities.map(c=><option key={c.slug} value={c.name}>{c.name}</option>)}</select><ChevronDown size={18} aria-hidden="true"/></label>:<h1 className="wxp-city">{name}</h1>}</header>
  {f&&effect&&today?<div className="wxp-body">
   <section className="wxp-now"><p className="wxp-temp">{degrees(f.now.temp)}</p><p className="wxp-cond">{nt(conditionKey(effect),lang)}</p>
    <p className="wxp-range"><span>{nt('feels',lang,{v:degrees(f.now.feels)})}</span><span dir="ltr">↓ {degrees(today.min)}  ↑ {degrees(today.max)}</span></p><p className="wxp-outlook"><Umbrella size={18} aria-hidden="true"/>{outlook(f,now,lang)}</p></section>
   <Hours f={f} lang={lang} lat={lat} lng={lng}/>
   <Week days={f.days} lang={lang} lat={lat} lng={lng}/>
   <Tiles f={f} now={now} lang={lang} lat={lat} lng={lng}/>
   <p className="wxp-credit">{f.updated&&nt('updated',lang,{t:clock(Date.parse(f.updated),lang)})+' · '}<a href="https://www.met.no/en" target="_blank" rel="noreferrer">MET Norway</a>, CC BY 4.0</p>
  </div>:<div className="wxp-wait" role="status">{failed?<><p>{failedLabel}</p><button type="button" onClick={retry}><RefreshCw size={17}/>{retryLabel}</button></>:<Loader2 size={30} className="spin"/>}</div>}
 </div>;
}

const COLUMN=60;
function Hours({f,lang,lat,lng}:{f:Forecast;lang:Lang;lat:number;lng:number}){
 const hours=f.hours.slice(0,48),row=useRef<HTMLDivElement>(null);
 if(!hours.length)return null;
 const temps=hours.map(h=>h.temp),low=Math.min(...temps),span=Math.max(4,Math.max(...temps)-low),y=(t:number)=>30-(t-low)/span*24;
 const line=hours.map((h,i)=>(i?'L':'M')+((i+.5)*COLUMN)+' '+y(h.temp).toFixed(1)).join('');
 // Sunrise and sunset stand between the hours they fall into.
 const sun=new Map<number,{rise:boolean;at:number}>();
 for(const day of [0,1,2]){const s=sunTimes(new Date(hours[0].t+day*86400000),lat,lng);for(const [at,rise] of [[s.sunrise,true],[s.sunset,false]] as const){const i=hours.findIndex(h=>at>=h.t&&at<h.t+3600000);if(i>=0)sun.set(i,{rise,at})}}
 const night=(t:number)=>{const s=sunTimes(new Date(t),lat,lng);return t+1800000<s.sunrise||t+1800000>s.sunset};
 return <section className="wxp-card wxp-hours"><h2>{nt('hourly',lang)}</h2><div className="wxp-scroll" ref={row} tabIndex={0} role="group" aria-label={nt('hourly',lang)}><div style={{width:hours.length*COLUMN}}>
  <ol>{hours.map((h,i)=>{const s=sun.get(i),l=local(h.t),chance=h.chance!==null&&h.chance>=15||wet(h);
   return <li key={h.t} className={l.hour===0&&i?'new-day':undefined}><time>{i===0?nt('now',lang):l.hour===0?new Intl.DateTimeFormat(intlTag(lang),{weekday:'short',timeZone:'Europe/Istanbul'}).format(h.t):clock(h.t,lang)}</time><WxIcon effect={weatherEffect(h.symbol)} night={night(h.t)}/>
    <b style={{transform:`translateY(${y(h.temp)}px)`}}>{degrees(h.temp)}</b><span className="wxp-rain">{chance?(h.chance!==null?percent(h.chance,lang):millimetres(h.rain,lang)):''}</span>
    <span className="wxp-suntime">{s&&<>{s.rise?<Sunrise size={14} aria-hidden="true"/>:<Sunset size={14} aria-hidden="true"/>}{clock(s.at,lang)}</>}</span></li>})}</ol>
  <svg className="wxp-line" width={hours.length*COLUMN} height="34" aria-hidden="true"><path d={line} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2" strokeLinejoin="round"/></svg>
 </div></div></section>;
}
function Week({days,lang,lat,lng}:{days:WeatherDay[];lang:Lang;lat:number;lng:number}){
 const low=Math.min(...days.map(d=>d.min)),high=Math.max(...days.map(d=>d.max)),span=Math.max(1,high-low);
 return <section className="wxp-card wxp-week"><h2>{nt('week',lang)}</h2>{days.map((d,i)=>{
  const noon=Date.parse(d.date+'T09:00:00Z'),e=weatherEffect(d.symbol),s=sunTimes(new Date(noon),lat,lng),rainy=(d.chance??0)>=15||d.rain>=.3;
  return <details key={d.date} name="wxp-week"><summary>
    <span className="wxp-day">{i===0?nt('today_short',lang):new Intl.DateTimeFormat(intlTag(lang),{weekday:'short',day:'numeric',timeZone:'Europe/Istanbul'}).format(noon)}</span>
    <span className="wxp-sign"><WxIcon effect={e} size={32}/><small>{rainy?(d.chance!==null?percent(d.chance,lang):millimetres(d.rain,lang)):''}</small></span>
    <span className="sr-only">{nt(conditionKey(e),lang)}</span>
    <span className="wxp-min">{degrees(d.min)}</span><i className="wxp-bar-line" aria-hidden="true"><i style={{insetInlineStart:(d.min-low)/span*100+'%',insetInlineEnd:(high-d.max)/span*100+'%',background:`linear-gradient(${'var(--wxp-dir,90deg)'},${warmth(d.min)},${warmth(d.max)})`}}/></i><span className="wxp-max">{degrees(d.max)}</span><ChevronDown size={17} className="wxp-more" aria-hidden="true"/></summary>
   <div className="wxp-day-open"><p>{nt(conditionKey(e),lang)}</p>
    <ul>{d.parts.map((p,k)=>p&&<li key={k}><span>{nt(('part_'+k) as NowWord,lang)}</span><WxIcon effect={weatherEffect(p.symbol)} night={k===0||k===3} size={30}/><b>{degrees(p.temp)}</b></li>)}</ul>
    <dl><div><dt>{nt('rain_word',lang)}</dt><dd>{millimetres(d.rain,lang)}</dd></div><div><dt>{nt('wind',lang)}</dt><dd>{windText(d.wind,lang)}</dd></div><div><dt>{nt('humidity',lang)}</dt><dd>{percent(d.humidity,lang)}</dd></div><div><dt>{nt('uv',lang)}</dt><dd>{decimal(d.uv,lang,0)}</dd></div><div className="wide"><dt>{nt('sun',lang)}</dt><dd>{clock(s.sunrise,lang)} – {clock(s.sunset,lang)}</dd></div></dl></div>
  </details>})}</section>;
}
/** Metres per second where people expect them, kilometres per hour elsewhere. */
function windText(ms:number,lang:Lang){const ru=lang==='ru'||lang==='ja'||lang==='ko'||lang==='zh';return new Intl.NumberFormat(intlTag(lang),{style:'unit',unit:ru?'meter-per-second':'kilometer-per-hour',maximumFractionDigits:0}).format(ru?ms:ms*3.6)}
const compass=(deg:number,lang:Lang)=>nt('compass',lang).split(',')[Math.round(deg/45)%8];

function Tiles({f,now,lang,lat,lng}:{f:Forecast;now:number;lang:Lang;lat:number;lng:number}){
 const h=f.now,s=sunTimes(new Date(now),lat,lng),day=f.hours.filter(x=>x.t<now+24*3600000),rain=day.reduce((a,x)=>a+x.rain,0),chance=Math.max(0,...day.map(x=>x.chance??0));
 const uv=f.days[0]?.uv??h.uv,level=uv<3?0:uv<6?1:uv<8?2:3,through=Math.min(1,Math.max(0,(now-s.sunrise)/(s.sunset-s.sunrise))),up=now>s.sunrise&&now<s.sunset;
 const moon=moonPhase(new Date(now)),moonName=nt('moon_names',lang).split('|')[Math.round(moon*8)%8];
 const angle=Math.PI*(1-through),x=60+50*Math.cos(angle),y=56-46*Math.sin(angle);
 const tile=(icon:React.ReactNode,title:string,value:React.ReactNode,note:React.ReactNode,extra?:React.ReactNode,className='')=><article className={'wxp-card wxp-tile '+className}><h3>{icon}{title}</h3><p className="wxp-value">{value}</p>{extra}<p className="wxp-note">{note}</p></article>;
 return <div className="wxp-tiles">
  {tile(<Wind size={16}/>,nt('wind',lang),windText(h.wind,lang),nt('wind_from',lang,{d:compass(h.from,lang)}),<svg className="wxp-dial" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="25" fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="2" strokeDasharray="1.6 4.95"/><g transform={`rotate(${h.from+180} 30 30)`}><path d="M30 9l7 15-7-4-7 4Z" fill="#fff"/><path d="M30 20v29" stroke="#fff" strokeWidth="2.6" strokeLinecap="round"/></g></svg>)}
  {tile(<Umbrella size={16}/>,nt('rain24',lang),millimetres(rain,lang),nt('chance',lang,{v:percent(chance,lang)}))}
  {tile(<Droplets size={16}/>,nt('humidity',lang),percent(h.humidity,lang),nt('dew',lang,{v:degrees(h.dew)}))}
  {tile(<Sun size={16}/>,nt('uv',lang),decimal(uv,lang,0),nt(('uv_'+level) as NowWord,lang),<i className="wxp-uv" aria-hidden="true"><i style={{insetInlineStart:Math.min(100,uv/11*100)+'%'}}/></i>)}
  {tile(up?<Sunset size={16}/>:<Sunrise size={16}/>,nt('sun',lang),<>{clock(s.sunrise,lang)} – {clock(s.sunset,lang)}</>,nt('daylight',lang,{d:duration((s.sunset-s.sunrise)/60000,lang,'short')}),<svg className="wxp-arc" viewBox="0 0 120 66" aria-hidden="true"><path d="M10 56A50 46 0 0 1 110 56" fill="none" stroke="rgba(255,255,255,.32)" strokeWidth="2.5" strokeDasharray="1 5" strokeLinecap="round"/><path d="M2 56h116" stroke="rgba(255,255,255,.3)" strokeWidth="1.5"/>{up&&<circle cx={x} cy={y} r="6.5" fill="#FFC93C"/>}</svg>,'wide')}
  {tile(<Gauge size={16}/>,nt('pressure',lang),lang==='ru'?<>{decimal(h.pressure*.750062,lang,0)} <small>{nt('mmhg',lang)}</small></>:<>{decimal(h.pressure,lang,0)} <small>hPa</small></>,trend(f,lang))}
  {tile(<Cloud size={16}/>,nt('clouds',lang),percent(h.cloud,lang),h.fog>=5?nt('fog_v',lang,{v:percent(h.fog,lang)}):nt('fog_none',lang))}
  {tile(<Moon size={16}/>,nt('moon',lang),<MoonDisc phase={moon}/>,moonName)}
 </div>;
}
/** The pressure a few hours from now, when the source has it. */
function trend(f:Forecast,lang:Lang){
 const later=f.hours[6];if(!later)return <Droplet size={0}/>;
 const show=(v:number)=>lang==='ru'?decimal(v*.750062,lang,0):decimal(v,lang,0);
 return <span dir="ltr">{clock(later.t,lang)} {later.pressure>f.now.pressure+.9?'↑':later.pressure<f.now.pressure-.9?'↓':'→'} {show(later.pressure)}</span>;
}
/** The lit part of the moon as seen from Türkiye. */
function MoonDisc({phase}:{phase:number}){
 const r=20,k=Math.cos(phase*2*Math.PI),waxing=phase<.5;
 // Half a disc on the lit side plus (or minus) an ellipse.
 const lit=`M0 ${-r}A${r} ${r} 0 0 ${waxing?1:0} 0 ${r}A${Math.abs(k)*r} ${r} 0 0 ${(k>0)===waxing?0:1} 0 ${-r}Z`;
 return <svg className="wxp-moon" viewBox="-22 -22 44 44" width="46" height="46" aria-hidden="true"><circle r={r} fill="rgba(255,255,255,.16)"/><path d={lit} fill="#F6EBC4"/></svg>;
}
