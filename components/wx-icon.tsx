import type {WeatherEffect} from '@/lib/weather-effect';

const SUN=<g><circle cx="0" cy="0" r="8.4" fill="#FFC93C"/><g stroke="#FFC93C" strokeWidth="2.6" strokeLinecap="round">{[0,45,90,135,180,225,270,315].map(a=><path key={a} d="M0-12.6V-16" transform={`rotate(${a})`}/>)}</g></g>;
const MOON=<path d="M6.5-11.2A12 12 0 1 0 12 3.6 9.6 9.6 0 0 1 6.5-11.2Z" fill="#F6E6A8"/>;
const CLOUD='M14 34h20.4a7.6 7.6 0 0 0 1.1-15.1A11 11 0 0 0 14.6 16 9 9 0 0 0 14 34Z';

/** Weather symbols drawn for City Guide; they sit on a dark sky (components/weather-page.tsx). */
export function WxIcon({effect:e,night=false,size=30}:{effect:WeatherEffect;night?:boolean;size?:number}){
 const falling=e.precip!=='none'||e.thunder,light=night?MOON:SUN,open=e.sky==='clear',behind=e.sky==='fair'||e.sky==='partly'||e.showers;
 const drops=e.intensity===1?[17,29]:e.intensity===3?[13,20,27,34]:[15,23.5,32];
 return <svg className="wx-icon" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
  {open?<g transform="translate(24 24) scale(1.15)">{light}</g>:<>
   {behind&&<g transform={e.sky==='fair'&&!falling?'translate(20 20)':'translate(32 14) scale(.82)'}>{light}</g>}
   {e.sky==='fog'?<g stroke="#E8EEF5" strokeWidth="3" strokeLinecap="round"><path d="M9 15h26M14 22h26M8 29h24M16 36h20"/></g>
    :<g transform={(falling?'translate(0 -6)':'translate(0 2)')+(e.sky==='fair'&&!falling?' translate(15 14) scale(.62)':'')}><path d={CLOUD} fill={falling||e.sky==='overcast'?'#CFD9E6':'#F4F7FB'}/></g>}
   {e.thunder&&<path d="M25 26l-7 10h5l-2 8 9-11h-5l3-7Z" fill="#FFC93C"/>}
   {e.precip==='rain'&&!e.thunder&&<g stroke="#7CC6FF" strokeWidth="2.8" strokeLinecap="round">{drops.map((x,i)=><path key={x} d={`M${x+2} ${33+(i%2)*2}l-2.6 6.4`}/>)}</g>}
   {e.precip==='rain'&&e.thunder&&<g stroke="#7CC6FF" strokeWidth="2.8" strokeLinecap="round"><path d="M14 33l-2.6 6.4M36 33l-2.6 6.4"/></g>}
   {e.precip==='snow'&&<g fill="#fff">{drops.map((x,i)=><circle key={x} cx={x} cy={35+(i%2)*5} r="2.3"/>)}</g>}
   {e.precip==='sleet'&&<><path d="M17 33l-2.6 6.4M33 33l-2.6 6.4" stroke="#7CC6FF" strokeWidth="2.8" strokeLinecap="round"/><circle cx="24" cy="38" r="2.4" fill="#fff"/></>}
  </>}
 </svg>;
}
