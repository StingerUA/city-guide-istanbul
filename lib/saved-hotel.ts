'use client';
import {useMemo,useSyncExternalStore} from 'react';
import {HOTEL_CODE,type HotelCard} from './hotels';
import type {Lang} from './model';

/**
 * The hotel whose QR code the guest scanned. Kept only in this browser (localStorage): the guide shows the
 * hotel on the map, sorts places by distance from it and keeps the card for the driver at hand.
 */
const KEY='city-guide-hotel',EVENT='city-guide-hotel',COUNTED='city-guide-hotel-counted';
type Saved=HotelCard&{savedAt:string};
function parse(raw:string|null):Saved|null{
 if(!raw)return null;
 try{
  const v=JSON.parse(raw) as Partial<Saved>;
  if(!v||typeof v.code!=='string'||!HOTEL_CODE.test(v.code)||typeof v.name!=='string'||typeof v.lat!=='number'||typeof v.lng!=='number')return null;
  // A stay is over after a month; an old hotel must not reorder the guide on the next trip.
  if(!v.savedAt||Date.now()-Date.parse(v.savedAt)>31*86400000)return null;
  return {code:v.code,name:v.name,address:String(v.address||''),district:String(v.district||''),lat:v.lat,lng:v.lng,phone:String(v.phone||''),savedAt:v.savedAt};
 }catch{return null}
}
const read=()=>{try{return localStorage.getItem(KEY)}catch{return null}};
export function saveHotelCard(h:HotelCard){
 try{localStorage.setItem(KEY,JSON.stringify({...h,savedAt:new Date().toISOString()}))}catch{}
 window.dispatchEvent(new Event(EVENT));
}
export function forgetHotel(){try{localStorage.removeItem(KEY)}catch{}window.dispatchEvent(new Event(EVENT))}
function subscribe(cb:()=>void){
 const onStorage=(e:StorageEvent)=>{if(e.key===KEY)cb()};
 window.addEventListener(EVENT,cb);window.addEventListener('storage',onStorage);
 return()=>{window.removeEventListener(EVENT,cb);window.removeEventListener('storage',onStorage)};
}
export function useSavedHotel(){
 const raw=useSyncExternalStore(subscribe,read,()=>null);
 return useMemo(()=>parse(raw),[raw]);
}
/** Tells the server once a day per phone and hotel that the page was opened, and once that the guest signed in. */
export function countVisit(code:string,event:'open'|'signin',lang:Lang){
 const mark=event==='open'?code+':open:'+new Date().toISOString().slice(0,10):code+':signin';
 let seen:string[]=[];
 try{const v=JSON.parse(localStorage.getItem(COUNTED)||'[]');if(Array.isArray(v))seen=v.filter(x=>typeof x==='string')}catch{}
 if(seen.includes(mark))return;
 fetch('/api/hotel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,event,lang}),keepalive:true})
  .then(r=>{if(r.ok)try{localStorage.setItem(COUNTED,JSON.stringify([...seen,mark].slice(-20)))}catch{}}).catch(()=>{});
}
