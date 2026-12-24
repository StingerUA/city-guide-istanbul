'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {PhotoCrossfade} from '@/components/photo-crossfade';
import {coverRect,focusOf,loadImage,mountScene} from '@/lib/gl';
import type {DayPhase} from '@/lib/sun-time';
import type {WeatherEffect} from '@/lib/weather-effect';
import {createWeather,type Weather} from '@/lib/weather-gl';

/**
 * Weather card background: Hagia Sophia at the current time of day in Istanbul with the
 * current weather over it (lib/weather-gl.ts): clouds that pass behind the domes, sun or
 * tonight's moon, rain, snow, fog, lightning.
 * The animation pauses when the card is off screen or the tab is hidden, and is a single
 * still picture for people who turn off motion. Without graphics support the photo stays,
 * greyed to match the weather (app/weather-scene.css).
 */
const src=(name:string,w:number)=>`/images/mosque/mosque-${name}-${w}.webp`;

export function WeatherScene({phase,effect}:{phase:DayPhase|null;effect:WeatherEffect|null}){
 const host=useRef<HTMLDivElement>(null),scene=useRef<Weather|null>(null),redraw=useRef<()=>void>(()=>{}),current=useRef(effect);
 const[photo,setPhoto]=useState<{img:HTMLImageElement;name:string}|null>(null);
 const onPhoto=useCallback((img:HTMLImageElement,name:string)=>setPhoto(p=>p?.name===name?p:{img,name}),[]);
 const known=!!effect,ready=known&&!!photo&&photo.name===phase;

 // a new weather (another city, a newer forecast) flows over in the running scene
 const key=effect?[effect.sky,effect.precip,effect.intensity,effect.thunder,effect.showers].join():'';
 useEffect(()=>{
  if(!effect)return;
  current.current=effect;scene.current?.set(effect);redraw.current();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key]);

 // the scene itself is built for one photo, that is, one time of day
 useEffect(()=>{
  const el=host.current;if(!el||!photo||!phase||photo.name!==phase||!current.current)return;
  let cancelled=false,stop=()=>{};
  loadImage('/images/mosque/mosque-sky-mask.png').then(mask=>{
   if(cancelled)return;
   const still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   const mounted=mountScene<Weather>(el,{still,
    create:canvas=>{scene.current=createWeather(canvas,{photo:photo.img,mask,phase});if(current.current)scene.current?.set(current.current,true);return scene.current},
    layout:s=>{const w=el.clientWidth,h=el.clientHeight;if(w&&h)s.resize(w,h,coverRect(w,h,1440,617,...focusOf(photo.img)))},
   });
   redraw.current=mounted.redraw;stop=mounted.stop;
  }).catch(()=>{/* the photo stays */});
  return()=>{cancelled=true;stop();scene.current=null;redraw.current=()=>{}};
 },[photo,phase,ready]);

 return <div className="wx-scene" data-phase={phase||'noon'} data-sky={effect?.sky||'none'} data-precip={effect?.precip||'none'} data-thunder={effect?.thunder?'':undefined} aria-hidden="true">
  <div className="wx-photo"><PhotoCrossfade name={phase} src={src} widths={[720,1440]} sizes="(min-width:1100px) 480px, calc(100vw - 32px)" onPhoto={onPhoto}/></div>
  <div ref={host} className="wx-live"/>
  <div className="wx-scrim"/>
 </div>;
}
