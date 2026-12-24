'use client';
import {useEffect,useState} from 'react';

type Layer={name:string;ready:boolean};

/**
 * Stacked photos: a new picture fades in over the old one once it has loaded,
 * then the old one is removed. `src(name,width)` gives the file for each width.
 * `onPhoto` receives every picture once it has loaded.
 */
export function PhotoCrossfade({name,src,widths,sizes,className,onPhoto}:{name:string|null;src:(name:string,w:number)=>string;widths:number[];sizes:string;className?:string;onPhoto?:(img:HTMLImageElement,name:string)=>void}){
 const[layers,setLayers]=useState<Layer[]>([]);
 useEffect(()=>{if(!name)return;setLayers(l=>{if(l[l.length-1]?.name===name)return l;const existing=l.find(x=>x.name===name);return[...l.filter(x=>x.name!==name).slice(-1),existing||{name,ready:false}]})},[name]);
 useEffect(()=>{const top=layers[layers.length-1];if(!top?.ready||layers.length<2)return;
  const id=window.setTimeout(()=>setLayers(l=>l[l.length-1]?.name===top.name?[l[l.length-1]]:l),900);return()=>window.clearTimeout(id)},[layers]);
 return <>{layers.map((l,i)=><img key={l.name} alt="" decoding="async" fetchPriority={i===layers.length-1?'high':'low'}
  src={src(l.name,widths[Math.min(1,widths.length-1)])} srcSet={widths.map(w=>src(l.name,w)+' '+w+'w').join(', ')} sizes={sizes}
  className={(className?className+' ':'')+(l.ready?'ready':'')}
  onLoad={e=>{setLayers(ls=>ls.map(x=>x.name===l.name?{...x,ready:true}:x));onPhoto?.(e.currentTarget,l.name)}}/>)}</>;
}
