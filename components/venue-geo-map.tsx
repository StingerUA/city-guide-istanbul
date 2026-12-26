'use client';

import React,{useEffect,useRef,useState} from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import type {Map as MapLibreMap,Marker} from 'maplibre-gl';
import type {VenueLocation,Lang} from '@/lib/model';
import {ISTANBUL_CENTER,MAP_LAND,MAP_MAX_BOUNDS,parseManifest,type MapManifest,type MapMode} from '@/lib/map-config';

/** A point that is not a catalogue place: the guest's hotel or the guest. */
export type MapMark={id:string;kind:'home'|'me';label:string;lat:number;lng:number};

type GeoMapProps={
 marks?:MapMark[];
 /** Numbers on the pins when they differ from the order of `points`. */
 badges?:Record<string,string>;
 /** Small pictures for the pins by kind, and the kind of each point; pins without one carry a number. */
 glyphs?:Record<string,React.ReactNode>;
 kinds?:Record<string,string>;
 points:VenueLocation[];
 activeId?:string;
 onPick?:(coordinates:{lat:number;lng:number})=>void;
 onSelect?:(id:string)=>void;
 height?:number;
 lang?:Lang;
 /** Where the map opens while there is no point yet. */
 center?:{lat:number;lng:number};
 /** Mouse-wheel zoom; off by default so small maps inside sheets do not steal page scrolling. */
 wheelZoom?:boolean;
};

type Runtime={ml:typeof import('maplibre-gl');mapStyle:typeof import('@/lib/map-style').mapStyle};
let runtime:Promise<Runtime>|null=null;
let manifest:Promise<MapManifest|null>|null=null;

// MapLibre (~1 MB) loads in the browser only, when a map is first shown. The server build drops
// these imports (import.meta.env.SSR), so the Worker bundle carries no MapLibre code and no
// worker file. The worker is a same-origin asset, so the strict CSP (worker-src 'self') holds.
function loadRuntime(){
 runtime??=import.meta.env.SSR?Promise.reject(new Error('Maps run in the browser only')):Promise.all([
   import('maplibre-gl'),import('@/lib/map-style'),
   import('maplibre-gl/dist/maplibre-gl-worker.mjs?url')
 ]).then(([ml,style,worker])=>{
   ml.setWorkerUrl(new URL(worker.default,location.href).href);
   ml.addProtocol(style.MAP_TILE_SCHEME,fetchTile);
   return {ml,mapStyle:style.mapStyle};
 }).catch(error=>{runtime=null;throw error});
 return runtime;
}
class TileError extends Error{
 constructor(message:string,readonly status?:number){super(message)}
}
// Map tiles with a timeout and a few retries: on a weak mobile connection a tile request can hang,
// and MapLibre would wait for it forever and leave the map grey.
async function fetchTile(params:{url:string},abort:AbortController):Promise<{data:ArrayBuffer;cacheControl?:string|null}>{
 const url=location.protocol+'//'+params.url.replace(/^[a-z]+:\/\//,'');
 for(let attempt=0;;attempt++){
   const attemptAbort=new AbortController();
   const stop=()=>attemptAbort.abort();
   abort.signal.addEventListener('abort',stop,{once:true});
   const timer=window.setTimeout(stop,8000+attempt*4000);
   try{
     const response=await fetch(url,{signal:attemptAbort.signal});
     if(response.status===204)return {data:new ArrayBuffer(0)};
     if(!response.ok)throw new TileError('Tile HTTP '+response.status,response.status);
     return {data:await response.arrayBuffer(),cacheControl:response.headers.get('Cache-Control')};
   }catch(error){
     const missing=error instanceof TileError&&error.status!==undefined&&error.status<500&&error.status!==429;
     if(abort.signal.aborted||missing||attempt>=3)throw error;
     await new Promise(resolve=>window.setTimeout(resolve,700*(attempt+1)));
   }finally{
     window.clearTimeout(timer);
     abort.signal.removeEventListener('abort',stop);
   }
 }
}

function loadManifest(){
 manifest??=fetch('/map/manifest.json').then(r=>r.ok?r.json():null).then(parseManifest).catch(()=>null)
   .then(value=>{if(!value)manifest=null;return value});
 return manifest;
}
function currentMode():MapMode{
 return typeof document!=='undefined'&&document.documentElement.dataset.mode==='dark'?'dark':'light';
}
function words(lang:Lang){
 if(lang==='tr')return {pick:'Haritadan konum seç',view:'İşletme konumları',help:'Haritaya dokunun, sürükleyin veya + / − ile yakınlaştırın.',failed:'Harita bu cihazda açılamadı.',unavailable:'Harita şu anda yüklenemedi.',credit:'Harita verileri',loading:'Harita yükleniyor…'};
 if(lang==='ru')return {pick:'Выберите место на карте',view:'Точки заведения',help:'Нажмите на карту, перемещайте её или используйте + / − для масштаба.',failed:'Карта не открылась на этом устройстве.',unavailable:'Карта сейчас недоступна.',credit:'Данные карты',loading:'Карта загружается…'};
 return {pick:'Select a location on the map',view:'Venue locations',help:'Click the map to select a point. Drag or use + / − to zoom.',failed:'The map could not be opened on this device.',unavailable:'The map is unavailable right now.',credit:'Map data',loading:'Loading map…'};
}

export default function VenueGeoMap({points,activeId,onPick,onSelect,height=320,lang='tr',center,wheelZoom=false,marks,badges,glyphs,kinds}:GeoMapProps){
 const ref=useRef<HTMLDivElement>(null),sprite=useRef<HTMLDivElement>(null);
 const map=useRef<MapLibreMap|null>(null);
 const rt=useRef<Runtime|null>(null);
 const markers=useRef(new Map<string,Marker>());
 const latest=useRef({points,onPick,onSelect,lang,center});
 const [created,setCreated]=useState(false);
 const [failed,setFailed]=useState(false);
 // "© OpenStreetMap" is shown when the map opens and folds into an (i) button after five seconds
 // or the first pan/zoom/click — the collapsing the OSMF attribution guideline allows.
 const [creditOpen,setCreditOpen]=useState(true);
 // Shown only when tiles take longer than a moment, so a slow connection does not look like a broken map.
 const [loading,setLoading]=useState(false);
 const [mode,setMode]=useState<MapMode>('light');
 const [tiles,setTiles]=useState<MapManifest|null>(null);
 const editable=!!onPick;
 const text=words(lang);
 const geo=points.map(p=>p.id+':'+p.lat.toFixed(5)+':'+p.lng.toFixed(5)).join('|');
 const labels=points.map(p=>p.label).join('|');
 const active=points.find(p=>p.id===activeId);
 const previousActive=useRef(activeId);
 const styleKey=useRef('');

 // Map event handlers always see the newest props.
 useEffect(()=>{latest.current={points,onPick,onSelect,lang,center}});

 // Follow the app's light/dark switch (html[data-mode]).
 useEffect(()=>{
   const root=document.documentElement;
   const read=()=>setMode(currentMode());
   read();
   const observer=new MutationObserver(read);
   observer.observe(root,{attributes:true,attributeFilter:['data-mode']});
   return ()=>observer.disconnect();
 },[]);

 // Create the map once.
 useEffect(()=>{
   let cancelled=false;
   const pins=markers.current;
   Promise.all([loadRuntime(),loadManifest()]).then(([runtimeValue,manifestValue])=>{
     if(cancelled||!ref.current)return;
     const {points:start,lang:startLang,center:startCenter}=latest.current;
     const first=start[0]||startCenter||ISTANBUL_CENTER;
     const startMode=currentMode();
     let instance:MapLibreMap;
     try{
       instance=new runtimeValue.ml.Map({
         container:ref.current,
         style:runtimeValue.mapStyle(manifestValue,startMode,startLang,location.origin),
         center:[first.lng,first.lat],zoom:14,minZoom:4,maxZoom:18,maxBounds:MAP_MAX_BOUNDS,
         attributionControl:false,dragRotate:false,pitchWithRotate:false,touchPitch:false,
         doubleClickZoom:!editable,scrollZoom:wheelZoom,localIdeographFontFamily:'sans-serif',
         // Static hosting redirects "@" in file names to "%40"; ask for the final address directly.
         transformRequest:(url,type)=>({url:type==='SpriteJSON'||type==='SpriteImage'?url.replace('@2x.','%402x.'):url})
       });
     }catch{
       setFailed(true);return;
     }
     instance.touchZoomRotate.disableRotation();
     instance.keyboard.disableRotation();
     const foldCredit=()=>setCreditOpen(false);
     instance.on('dragstart',foldCredit);
     instance.on('zoomstart',event=>{if(event.originalEvent)foldCredit()});
     // "Loading" hint when tiles take longer than a moment (fetchTile retries the slow ones).
     let hint:number|undefined;
     instance.on('dataloading',event=>{
       if(event.dataType==='source'&&hint===undefined)hint=window.setTimeout(()=>setLoading(true),700);
     });
     instance.on('idle',()=>{window.clearTimeout(hint);hint=undefined;setLoading(false)});
     instance.on('remove',()=>window.clearTimeout(hint));
     instance.on('click',event=>{
       foldCredit();
       const target=event.originalEvent.target as HTMLElement|null;
       if(target?.closest('.maplibregl-marker'))return;
       latest.current.onPick?.({lat:event.lngLat.lat,lng:event.lngLat.lng});
     });
     styleKey.current=[manifestValue?.build,startMode,startLang].join('|');
     rt.current=runtimeValue;
     map.current=instance;
     setTiles(manifestValue);
     setCreated(true);
   }).catch(()=>{if(!cancelled)setFailed(true)});
   return ()=>{
     cancelled=true;
     pins.forEach(pin=>pin.remove());
     pins.clear();
     map.current?.remove();
     map.current=null;
     setCreated(false);
   };
 // The map is created once; later prop changes are applied by the effects below.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);

 useEffect(()=>{
   if(!created)return;
   const timer=window.setTimeout(()=>setCreditOpen(false),5000);
   return ()=>window.clearTimeout(timer);
 },[created]);

 // Light/dark flavour and label language.
 useEffect(()=>{
   const instance=map.current,runtimeValue=rt.current;
   const key=[tiles?.build,mode,lang].join('|');
   if(!created||!instance||!runtimeValue||key===styleKey.current)return;
   styleKey.current=key;
   instance.setStyle(runtimeValue.mapStyle(tiles,mode,lang,location.origin));
 },[created,tiles,mode,lang]);

 // Numbered pins.
 useEffect(()=>{
   const instance=map.current,runtimeValue=rt.current;
   if(!created||!instance||!runtimeValue)return;
   const keep=new Set(points.map(p=>p.id));
   for(const [id,pin] of markers.current)if(!keep.has(id)){pin.remove();markers.current.delete(id)}
   points.forEach((point,i)=>{
     let pin=markers.current.get(point.id);
     if(!pin){
       const element=document.createElement('button');
       element.type='button';
       element.className='venue-map-pin';
       element.addEventListener('click',event=>{event.stopPropagation();latest.current.onSelect?.(point.id)});
       pin=new runtimeValue.ml.Marker({element,anchor:'bottom'}).setLngLat([point.lng,point.lat]).addTo(instance);
       markers.current.set(point.id,pin);
     }else pin.setLngLat([point.lng,point.lat]);
     const element=pin.getElement();
     const kind=kinds?.[point.id],glyph=kind?sprite.current?.querySelector(`[data-glyph="${kind}"]>svg`):null;
     if(!glyph)element.textContent=badges?.[point.id]||String(i+1);
     else if(element.dataset.kind!==kind){element.dataset.kind=kind;element.replaceChildren(glyph.cloneNode(true))}
     element.title=point.label;
     element.setAttribute('aria-label',point.label);
     element.classList.toggle('active',point.id===activeId);
     element.style.zIndex=point.id===activeId?'4':'3';
   });
 // geo and labels capture the point values even if the array identity changes every render.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[created,geo,labels,activeId]);

 // Hotel and visitor marks: drawn next to the numbered pins and left out of the automatic zoom.
 const markKey=(marks||[]).map(m=>[m.id,m.kind,m.label,m.lat.toFixed(5),m.lng.toFixed(5)].join(':')).join('|');
 useEffect(()=>{
   const instance=map.current,runtimeValue=rt.current;
   if(!created||!instance||!runtimeValue||!marks?.length)return;
   const drawn=marks.map(mark=>{
     const element=document.createElement('span');
     element.className='venue-map-mark '+mark.kind;
     element.title=mark.label;
     element.setAttribute('role','img');
     element.setAttribute('aria-label',mark.label);
     return new runtimeValue.ml.Marker({element,anchor:mark.kind==='home'?'bottom':'center'}).setLngLat([mark.lng,mark.lat]).addTo(instance);
   });
   return ()=>drawn.forEach(marker=>marker.remove());
 // markKey stands for the values inside marks.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[created,markKey]);

 // Show every point when viewing several of them.
 useEffect(()=>{
   const instance=map.current,runtimeValue=rt.current,frame=ref.current;
   if(!created||!instance||!runtimeValue||!frame)return;
   const fit=()=>{
     const list=latest.current.points;
     if(editable||list.length<2)return;
     const bounds=new runtimeValue.ml.LngLatBounds();
     list.forEach(p=>bounds.extend([p.lng,p.lat]));
     instance.fitBounds(bounds,{padding:45,maxZoom:16,duration:0});
   };
   fit();
   const observer=new ResizeObserver(()=>{instance.resize();fit()});
   observer.observe(frame);
   return ()=>observer.disconnect();
 },[created,geo,editable]);

 // Centre on a newly selected point.
 useEffect(()=>{
   if(active&&previousActive.current!==activeId)map.current?.easeTo({center:[active.lng,active.lat],duration:400});
   previousActive.current=activeId;
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[activeId,active?.lat,active?.lng]);

 return <div className="venue-geo-map">
   {glyphs&&<div ref={sprite} hidden>{Object.entries(glyphs).map(([kind,node])=><span key={kind} data-glyph={kind}>{node}</span>)}</div>}
   <div className={'venue-map-canvas'+(editable?' is-editable':'')}
     style={{height,background:MAP_LAND[mode]}} role="group"
     aria-label={editable?text.pick:text.view}>
     <div ref={ref} className="venue-map-gl"/>
     {failed?<p className="venue-map-failed">{text.failed}</p>
       :created&&!tiles&&<p className="venue-map-failed">{text.unavailable}</p>}
     {loading&&!failed&&tiles&&<p className="venue-map-loading" role="status"><span aria-hidden="true"/>{text.loading}</p>}
     <div className="venue-map-zoom">
       <button type="button" title="Zoom in" aria-label="Zoom in" onClick={()=>{setCreditOpen(false);map.current?.zoomIn()}}>+</button>
       <button type="button" title="Zoom out" aria-label="Zoom out" onClick={()=>{setCreditOpen(false);map.current?.zoomOut()}}>−</button>
     </div>
     <div className={'venue-map-attribution'+(creditOpen?' is-open':'')}>
       {creditOpen&&<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>}
       <button type="button" className="venue-map-credit" title={text.credit} aria-label={text.credit}
         aria-expanded={creditOpen} onClick={()=>setCreditOpen(open=>!open)}>i</button>
     </div>
   </div>
   {editable&&<p className="venue-map-help">{text.help}</p>}
 </div>;
}
