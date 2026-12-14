'use client';
import {useEffect,useState} from 'react';
import {bridgePhase,type BridgePhase} from '@/lib/bridge-time';

type Layer={name:string;ready:boolean};
const WIDTHS=[960,1600,2400];
const src=(name:string,w:number)=>`/images/bridge/bridge-${name}-${w}.webp`;

/** Re-checks the time every minute and whenever the tab comes back into view. */
function useBridgePhase(){
 const[phase,setPhase]=useState<BridgePhase|null>(null);
 useEffect(()=>{
  const tick=()=>setPhase(bridgePhase(new Date()));tick();
  const id=window.setInterval(tick,60000);document.addEventListener('visibilitychange',tick);
  return()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',tick)};
 },[]);
 return phase;
}

/**
 * Bosphorus Bridge photo behind the home header: morning, midday and sunset by
 * day, and at night the bridge lights take the colour of the chosen theme.
 * A new picture fades in over the old one once it has loaded.
 */
export function BridgeBackdrop({theme}:{theme:string}){
 const phase=useBridgePhase();
 const name=phase?phase==='night'?'night-'+(['pink','blue','green'].includes(theme)?theme:'pink'):phase:null;
 const[layers,setLayers]=useState<Layer[]>([]);
 useEffect(()=>{if(!name)return;setLayers(l=>{if(l[l.length-1]?.name===name)return l;const existing=l.find(x=>x.name===name);return[...l.filter(x=>x.name!==name).slice(-1),existing||{name,ready:false}]})},[name]);
 useEffect(()=>{const top=layers[layers.length-1];if(!top?.ready||layers.length<2)return;
  const id=window.setTimeout(()=>setLayers(l=>l[l.length-1]?.name===top.name?[l[l.length-1]]:l),900);return()=>window.clearTimeout(id)},[layers]);
 return <div className="bridge-backdrop" data-phase={phase||'night'} aria-hidden="true">
  {layers.map((l,i)=><img key={l.name} alt="" decoding="async" fetchPriority={i===layers.length-1?'high':'low'}
   src={src(l.name,1600)} srcSet={WIDTHS.map(w=>src(l.name,w)+' '+w+'w').join(', ')} sizes="100vw"
   className={l.ready?'ready':undefined}
   onLoad={()=>setLayers(ls=>ls.map(x=>x.name===l.name?{...x,ready:true}:x))}/>)}
 </div>;
}
