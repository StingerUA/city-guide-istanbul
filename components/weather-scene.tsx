'use client';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {PhotoCrossfade} from '@/components/photo-crossfade';
import {loadImage,mountScene} from '@/lib/gl';
import {landmarkPhoto,landmarkSky,type Landmark} from '@/lib/landmarks';
import type {DayPhase} from '@/lib/sun-time';
import type {WeatherEffect} from '@/lib/weather-effect';
import {createWeather,type Weather} from '@/lib/weather-gl';

/**
 * Weather page background: a sight of Istanbul (lib/landmarks.ts) at the current time of day in Istanbul with the
 * current weather over it (lib/weather-gl.ts): clouds that pass behind the domes, sun or
 * tonight's moon, rain, snow, fog, lightning.
 * The animation pauses when the card is off screen or the tab is hidden, and is a single
 * still picture for people who turn off motion. Without graphics support the photo stays,
 * greyed to match the weather (app/weather-scene.css).
 */
export function WeatherScene({phase,effect,landmark}:{phase:DayPhase|null;effect:WeatherEffect|null;landmark:Landmark}){
 const frame=useRef<HTMLDivElement>(null),src=useCallback((name:string,w:number)=>landmarkPhoto(landmark.id,name,w),[landmark.id]);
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
  loadImage(landmarkSky(landmark.id)).then(mask=>{
   if(cancelled)return;
   const still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   const mounted=mountScene<Weather>(el,{still,
    create:canvas=>{scene.current=createWeather(canvas,{photo:photo.img,mask,phase,trees:landmark.trees});if(current.current)scene.current?.set(current.current,true);return scene.current},
    // the style sheet places the photo; the sky and the rain go on above and beside it
    layout:s=>{const w=el.clientWidth,h=el.clientHeight,f=frame.current;if(w&&h&&f?.offsetWidth)s.resize(w,h,[-f.offsetLeft/f.offsetWidth,-f.offsetTop/f.offsetHeight,w/f.offsetWidth,h/f.offsetHeight])},
   });
   redraw.current=mounted.redraw;stop=mounted.stop;
  }).catch(()=>{/* the photo stays */});
  return()=>{cancelled=true;stop();scene.current=null;redraw.current=()=>{}};
 },[photo,phase,ready,landmark]);

 return <div className="wx-scene" data-phase={phase||'noon'} data-sky={effect?.sky||'none'} data-precip={effect?.precip||'none'} data-thunder={effect?.thunder?'':undefined} aria-hidden="true"
  style={{'--from':landmark.phone[0],'--part':landmark.phone[1]-landmark.phone[0]} as React.CSSProperties}>
  <div className="wx-photo" ref={frame}><PhotoCrossfade name={phase} src={src} widths={[720,1440]} sizes="(min-width:1100px) 100vw, 175vw" onPhoto={onPhoto}/></div>
  <div ref={host} className="wx-live"/>
  <div className="wx-scrim"/>
 </div>;
}
