'use client';
import {useCallback,useState} from 'react';
import {BedDouble,Car,X} from 'lucide-react';
import {DriverScreen,hotelAddress} from '@/components/driver-card';
import type {HotelCard} from '@/lib/hotels';
import type {Lang,Venue} from '@/lib/model';
import {distanceKm,formatDistance} from '@/lib/local-profile';
import {forgetHotel} from '@/lib/saved-hotel';
import {qt} from '@/lib/qr-i18n';

/** Shown on the home page only to a guest who came through a hotel's QR code. `places` stays empty without an account. */
export function HotelStrip({hotel,lang,places,onPlace,onAll}:{hotel:HotelCard;lang:Lang;places:Venue[];onPlace:(v:Venue)=>void;onAll:()=>void}){
 const [driver,setDriver]=useState(false);const close=useCallback(()=>setDriver(false),[]);
 // Ten to fifteen minutes on foot.
 const pictured=(v:Venue)=>!!v.image&&!/^\/images\/(categories|worship)\//.test(v.image);
 const near=places.filter(pictured).map(v=>({v,km:distanceKm(hotel,v)})).filter(x=>x.km<=1).sort((a,b)=>a.km-b.km).slice(0,8);
 return <section className="hotel-strip" aria-label={qt('strip_hotel',lang)}>
  <div className="hotel-strip-head"><span className="hotel-strip-icon"><BedDouble size={21} aria-hidden="true"/></span><p><small>{qt('strip_hotel',lang)}</small><b>{hotel.name}</b><span>{hotelAddress(hotel)}</span></p>
   <button type="button" className="hotel-strip-x" onClick={forgetHotel} aria-label={qt('strip_remove',lang)} title={qt('strip_remove',lang)}><X size={18}/></button></div>
  <button type="button" className="button primary" onClick={()=>setDriver(true)}><Car size={18} aria-hidden="true"/>{qt('strip_driver',lang)}</button>
  {near.length>0&&<div className="hotel-near"><h2>{qt('strip_near',lang)}<button type="button" className="text-button" onClick={onAll}>{qt('strip_all',lang)}</button></h2>
   <div className="hotel-near-row">{near.map(({v,km})=><button type="button" key={v.id} onClick={()=>onPlace(v)}><img src={v.image} alt="" loading="lazy"/><b>{v.name}</b><span>{formatDistance(km,lang)}</span></button>)}</div></div>}
  {driver&&<DriverScreen hotel={hotel} lang={lang} onClose={close}/>}
 </section>;
}
