'use client';
import {useMemo,useSyncExternalStore} from 'react';

/**
 * A visitor's own profile without an account (no phone, no password): name, interests,
 * location choice. Kept only in this browser (localStorage); never sent to the server.
 * Filled in by components/profile-setup.tsx and edited in the account section.
 */
export type LocalProfile={first:string;last:string;birth:string;gender:''|'female'|'male'|'none';country:string;email:string;
 stayOn:boolean;stay:string;interests:string[];location:''|'granted'|'denied';updatedAt:string};
const KEY='city-guide-guest-profile',EVENT='city-guide-guest-profile';
export const emptyProfile=():LocalProfile=>({first:'',last:'',birth:'',gender:'',country:'',email:'',stayOn:false,stay:'',interests:[],location:'',updatedAt:''});

function parse(raw:string|null):LocalProfile|null{
 if(!raw)return null;
 try{const v=JSON.parse(raw);return v&&typeof v==='object'?{...emptyProfile(),...v,interests:Array.isArray(v.interests)?v.interests.filter((x:unknown)=>typeof x==='string'):[]}:null}catch{return null}
}
export function readProfile(){try{return parse(localStorage.getItem(KEY))}catch{return null}}
export function saveProfile(p:LocalProfile){
 try{localStorage.setItem(KEY,JSON.stringify({...p,first:p.first.trim(),last:p.last.trim(),email:p.email.trim(),stay:p.stay.trim(),updatedAt:new Date().toISOString()}))}catch{}
 window.dispatchEvent(new Event(EVENT));
}
export function clearProfile(){try{localStorage.removeItem(KEY)}catch{}window.dispatchEvent(new Event(EVENT))}

function subscribe(cb:()=>void){
 const onStorage=(e:StorageEvent)=>{if(e.key===KEY)cb()};
 window.addEventListener(EVENT,cb);window.addEventListener('storage',onStorage);
 return()=>{window.removeEventListener(EVENT,cb);window.removeEventListener('storage',onStorage)};
}
/** The saved profile, updated live when it changes (also from another tab). */
export function useLocalProfile(){
 const raw=useSyncExternalStore(subscribe,()=>{try{return localStorage.getItem(KEY)}catch{return null}},()=>null);
 return useMemo(()=>parse(raw),[raw]);
}

/** Straight-line distance in km between two points. */
export function distanceKm(a:{lat:number;lng:number},b:{lat:number;lng:number}){
 const r=Math.PI/180,dLat=(b.lat-a.lat)*r,dLng=(b.lng-a.lng)*r;
 const h=Math.sin(dLat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLng/2)**2;
 return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
}
/** "850 m" / "1,2 km" in the visitor's language. */
export function formatDistance(km:number,lang:string){
 const locale=lang==='zh'?'zh-CN':lang;
 if(km<1)return new Intl.NumberFormat(locale,{style:'unit',unit:'meter',maximumFractionDigits:0}).format(Math.max(10,Math.round(km*100)*10));
 return new Intl.NumberFormat(locale,{style:'unit',unit:'kilometer',maximumFractionDigits:km<10?1:0}).format(km);
}
