'use client';
import {useEffect,useRef,useState} from 'react';
import {bw} from '@/lib/banners';
import type {Lang} from '@/lib/model';

export type Slide={id:string;title:string;text:string;place?:string;image:string;/** Paid by a partner: says so. */ad:boolean;sample?:string;onOpen:()=>void};
const PAUSE=15000;
/** Banners above the ideas: one at a time, swiped by hand or moving on by themselves every 15 seconds. */
export function BannerCarousel({slides,lang}:{slides:Slide[];lang:Lang}){
 const row=useRef<HTMLDivElement>(null),[at,setAt]=useState(0),touched=useRef(0),n=slides.length,active=Math.min(at,n-1);
 const go=(i:number,smooth=true)=>{const el=row.current?.children[i] as HTMLElement|undefined;if(el&&row.current)row.current.scrollBy({left:el.getBoundingClientRect().left-row.current.getBoundingClientRect().left,behavior:smooth?'smooth':'instant'})};
 useEffect(()=>{
  if(n<2||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const id=window.setInterval(()=>{
   const box=row.current?.getBoundingClientRect();
   if(document.hidden||Date.now()-touched.current<PAUSE||!box||box.bottom<0||row.current?.contains(document.activeElement))return;
   go((active+1)%n);
  },PAUSE);
  return()=>window.clearInterval(id);
 },[active,n]);
 // Offers arrive a moment after the page and stand first: start from them.
 const first=slides[0]?.id;
 useEffect(()=>{if(!touched.current){row.current?.scrollTo({left:0,behavior:'instant'});setAt(0)}},[first,n]);
 if(!n)return null;
 const settle=()=>{const el=row.current;if(!el)return;const left=el.getBoundingClientRect().left;let best=0,gap=1e9;
  Array.from(el.children).forEach((c,i)=>{const d=Math.abs(c.getBoundingClientRect().left-left);if(d<gap){gap=d;best=i}});setAt(best)};
 const hold=()=>{touched.current=Date.now()};
 return <section className="banners" aria-label={bw('offers',lang)}>
  <div className="banners-row" ref={row} onScroll={settle} onPointerDown={hold} onWheel={hold}>
   {slides.map((s,i)=><button type="button" key={s.id} className="banner" onClick={s.onOpen}>
    <img src={s.image} alt="" loading={i?'lazy':'eager'} decoding="async"/>
    <span className="banner-text"><b>{s.title}</b>{(s.text||s.place)&&<span>{[s.place,s.text].filter(Boolean).join(' · ')}</span>}</span>
    {(s.ad||s.sample)&&<em>{s.sample||bw('ad',lang)}</em>}
   </button>)}
  </div>
  {n>1&&<div className="banner-dots">{slides.map((s,i)=><button type="button" key={s.id} aria-current={i===active} aria-label={bw('show',lang,{n:i+1})} onClick={()=>{hold();go(i)}}><i/></button>)}</div>}
 </section>;
}
