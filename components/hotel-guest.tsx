'use client';
import {useEffect} from 'react';
import {Compass,Navigation,Phone} from 'lucide-react';
import {DriverCard,hotelAddress} from '@/components/driver-card';
import {LangSelect} from '@/components/lang-select';
import {usePageLang} from '@/components/use-page-lang';
import VenueGeoMap from '@/components/venue-geo-map';
import type {HotelCard} from '@/lib/hotels';
import type {Lang} from '@/lib/model';
import {countVisit,saveHotelCard} from '@/lib/saved-hotel';
import {qt} from '@/lib/qr-i18n';
import {gt} from '@/lib/guest-i18n';

/**
 * What a guest sees after scanning the QR code at the reception (/h/<code>). Works without an account and shows
 * only the hotel itself: catalogue places stay behind sign-in, like everywhere else in the guide.
 */
export function HotelGuest({hotel,signedIn,firstLang}:{hotel:HotelCard|null;signedIn:boolean;firstLang:Lang}){
 const [lang,setLang]=usePageLang(firstLang);
 useEffect(()=>{if(hotel){saveHotelCard(hotel);countVisit(hotel.code,'open',lang)}
 // Once per page: a later language change is not another visit.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[hotel]);
 const auth=(mode:string)=>'/signin?'+mode+'return_to=%2Ftourist&lang='+lang;
 return <main className="scan-page">
  <header className="scan-head"><a className="scan-brand" href="/tourist">City Guide</a><LangSelect lang={lang} onChange={setLang}/></header>
  {!hotel?<section className="scan-off"><h1>{qt('hotel_off',lang)}</h1><p>{qt('hotel_off_text',lang)}</p><a className="button primary" href="/tourist"><Compass size={18} aria-hidden="true"/>{qt('open_guide',lang)}</a></section>:<>
  <div className="scan-title"><h1>{qt('hotel_title',lang)}</h1></div>
  <DriverCard hotel={hotel} lang={lang}/>
  <section className="scan-hotel" aria-label={qt('hotel_yours',lang)}>
   <VenueGeoMap points={[]} center={hotel} marks={[{id:'hotel',kind:'home',label:hotel.name,lat:hotel.lat,lng:hotel.lng}]} height={230} lang={lang}/>
   <p><small>{qt('hotel_yours',lang)}</small><b>{hotel.name}</b><span>{hotelAddress(hotel)}</span></p>
   <div className="scan-row">
    <a className="button" href={`https://www.google.com/maps/dir/?api=1&destination=${hotel.lat},${hotel.lng}`} target="_blank" rel="noreferrer"><Navigation size={17} aria-hidden="true"/>{qt('route',lang)}</a>
    {hotel.phone&&<a className="button" href={'tel:'+hotel.phone.replace(/[^+\d]/g,'')}><Phone size={17} aria-hidden="true"/>{qt('call_hotel',lang)}</a>}
   </div>
  </section>
  <section className="scan-next">
   <h2>{qt('next_title',lang)}</h2><p>{qt(signedIn?'next_user':'next_guest',lang)}</p>
   <div className="scan-row">{signedIn?<a className="button primary" href="/tourist"><Compass size={18} aria-hidden="true"/>{qt('open_guide',lang)}</a>
    :<><a className="button primary" href={auth('mode=signup&')}>{gt('guest_signup',lang)}</a><a className="button" href={auth('')}>{gt('guest_signin',lang)}</a></>}</div>
  </section>
  <section className="scan-help"><div><h2>{qt('help_title',lang)}</h2><p>{qt('help_112',lang)}</p></div><a href="tel:112" dir="ltr"><Phone size={18} aria-hidden="true"/>112</a></section>
  </>}
 </main>;
}
