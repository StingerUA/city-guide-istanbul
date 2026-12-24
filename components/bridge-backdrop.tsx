'use client';
import {useCallback,useEffect,useRef} from 'react';
import {PhotoCrossfade} from '@/components/photo-crossfade';
import {useDayPhase} from '@/components/use-day-phase';
import {coverRect,mountScene} from '@/lib/gl';
import {createWater,SHORE,type Water} from '@/lib/water-gl';

const src=(name:string,w:number)=>`/images/bridge/bridge-${name}-${w}.webp`;

/**
 * Bosphorus Bridge photo behind the home header: morning, midday and sunset by
 * day, and at night the bridge lights take the colour of the chosen theme.
 * The water of the strait moves (lib/water-gl.ts); without graphics support, or
 * with reduced motion, the plain photo stays.
 */
export function BridgeBackdrop({theme}:{theme:string}){
 const day=useDayPhase();
 const phase=day==='dawn'?'morning':day==='evening'?'sunset':day;
 const name=phase?phase==='night'?'night-'+(['pink','blue','green'].includes(theme)?theme:'pink'):phase:null;
 const host=useRef<HTMLDivElement>(null),water=useRef<Water|null>(null),photo=useRef<{img:HTMLImageElement;night:boolean}|null>(null);

 const onPhoto=useCallback((img:HTMLImageElement,shown:string)=>{
  photo.current={img,night:shown.startsWith('night')};
  water.current?.photo(img,photo.current.night);
 },[]);

 useEffect(()=>{
  const el=host.current;
  if(!el||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const scene=mountScene<Water>(el,{
   create:canvas=>{
    water.current=createWater(canvas);
    if(water.current&&photo.current)water.current.photo(photo.current.img,photo.current.night);
    return water.current;
   },
   // the canvas covers only the water: from the shoreline of the photo to the bottom of the header
   layout:(s,canvas)=>{
    const w=el.clientWidth,h=el.clientHeight,focus=parseFloat(getComputedStyle(el).getPropertyValue('--bridge-y'))/100;
    const[left,top,width,height]=coverRect(w,h,1600,686,.5,Number.isFinite(focus)?focus:.5);
    const shore=Math.max(0,(SHORE-top)/height*h);
    canvas.style.top=shore+'px';canvas.style.height=h-shore+'px';
    s.resize(w,Math.max(1,h-shore),[left,width,Math.max(0,top-SHORE)/(1-SHORE),(top+height-Math.max(SHORE,top))/(1-SHORE)]);
   },
  });
  return()=>{scene.stop();water.current=null};
 },[]);

 return <div ref={host} className="bridge-backdrop" data-phase={phase||'night'} aria-hidden="true">
  <PhotoCrossfade name={name} src={src} widths={[960,1600,2400]} sizes="100vw" onPhoto={onPhoto}/>
 </div>;
}
