'use client';
import React,{useEffect,useState} from 'react';
import {Download,Loader2,Maximize2,Phone,X} from 'lucide-react';
import {createPortal} from 'react-dom';
import type {HotelCard} from '@/lib/hotels';
import type {Lang} from '@/lib/model';
import {DRIVER_PHRASE,qt} from '@/lib/qr-i18n';

export function hotelAddress(h:Pick<HotelCard,'address'|'district'>){
 const low=(s:string)=>s.toLocaleLowerCase('tr');
 return h.district&&!low(h.address).includes(low(h.district))?h.address+', '+h.district:h.address;
}
/** Something for the taxi driver on the whole screen: Turkish text, very large, nothing else around it. The screen stays on. */
export function DriverSheet({label,meaning,lang,onClose,children}:{label:string;meaning?:string;lang:Lang;onClose:()=>void;children:React.ReactNode}){
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};
  window.addEventListener('keydown',key);
  let lock:{release:()=>Promise<void>}|undefined;
  void (navigator as unknown as {wakeLock?:{request:(t:'screen')=>Promise<typeof lock>}}).wakeLock?.request('screen').then(l=>{lock=l}).catch(()=>{});
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  return()=>{window.removeEventListener('keydown',key);document.body.style.overflow=overflow;void lock?.release().catch(()=>{})};
 },[onClose]);
 return createPortal(<div className="driver-screen" role="dialog" aria-modal="true" aria-label={label}>
  <button type="button" className="driver-close" onClick={onClose} aria-label={qt('close',lang)} autoFocus><X size={28}/></button>
  <div lang="tr" dir="ltr">{children}</div>
  <p className="driver-meaning">{meaning}</p>
 </div>,document.body);
}
/** The hotel address for a taxi driver. */
export function DriverScreen({hotel,lang,onClose}:{hotel:HotelCard;lang:Lang;onClose:()=>void}){
 return <DriverSheet label={qt('driver_title',lang)} meaning={lang!=='tr'?qt('driver_meaning',lang):undefined} lang={lang} onClose={onClose}>
  <p className="driver-phrase">{DRIVER_PHRASE}</p>
  <p className="driver-hotel">{hotel.name}</p>
  <p className="driver-address">{hotelAddress(hotel)}</p>
  {hotel.phone&&<a className="driver-phone" href={'tel:'+hotel.phone.replace(/[^+\d]/g,'')}><Phone size={24} aria-hidden="true"/>{hotel.phone}</a>}
 </DriverSheet>;
}
/** The pink card of the hotel page. */
export function DriverCard({hotel,lang}:{hotel:HotelCard;lang:Lang}){
 const [big,setBig]=useState(false);const [saving,setSaving]=useState(false);
 async function save(){
  setSaving(true);
  try{const {driverImage,downloadBlob,fileSlug}=await import('@/lib/qr-poster');downloadBlob(await driverImage(hotel),'taksi-'+fileSlug(hotel.name)+'.png')}catch{setBig(true)}finally{setSaving(false)}
 }
 return <section className="driver-card">
  <h2>{qt('driver_title',lang)}</h2>
  <div lang="tr" dir="ltr"><p className="driver-card-phrase">{DRIVER_PHRASE}</p><p className="driver-card-address"><b>{hotel.name}</b><br/>{hotelAddress(hotel)}</p></div>
  {lang!=='tr'&&<p className="driver-card-meaning">{qt('driver_meaning',lang)}</p>}
  <div className="driver-card-actions">
   <button type="button" className="solid" onClick={()=>setBig(true)}><Maximize2 size={18} aria-hidden="true"/>{qt('driver_big',lang)}</button>
   <button type="button" onClick={()=>void save()} disabled={saving}>{saving?<Loader2 size={18} className="spin"/>:<Download size={18} aria-hidden="true"/>}{qt('driver_save',lang)}</button>
  </div>
  <small>{qt('driver_save_hint',lang)}</small>
  {big&&<DriverScreen hotel={hotel} lang={lang} onClose={()=>setBig(false)}/>}
 </section>;
}
