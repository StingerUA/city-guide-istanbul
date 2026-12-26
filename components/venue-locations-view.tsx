'use client';
import {useState} from 'react';
import type {Venue,VenueLocation,Lang} from '@/lib/model';
import {venueLocations} from '@/lib/model';
import {extraTranslation} from '@/lib/i18n-extra';
import {placeIcon} from '@/lib/catalog-design';
import VenueGeoMap from './venue-geo-map';
const words={
 tr:{branches:'Şubeler',directions:'Yol tarifi'},
 ru:{branches:'Филиалы',directions:'Маршрут'},
 en:{branches:'Locations',directions:'Directions'}
};
function localizedWords(lang:Lang){
 const base=words[lang as 'tr'|'ru'|'en']||words.en;
 return {
  branches:extraTranslation('location_branches',lang)||base.branches,
  directions:extraTranslation('location_directions',lang)||base.directions
 };
}
export function VenueLocationsView({venue,lang}: {venue:Venue;lang:Lang}){
 const points=venueLocations(venue);
 const labels=localizedWords(lang);
 const [activeId,setActiveId]=useState(points[0].id);
 const selected=points.find(p=>p.id===activeId)||points[0];
 return <div className="venue-visitor-locations">
   <VenueGeoMap points={points} activeId={selected.id} onSelect={setActiveId} lang={lang} height={280}/>
   <h4>{labels.branches} ({points.length})</h4>
   <div className="venue-visitor-branches">
     {points.map((p,i)=><button key={p.id} type="button"
       className={'venue-visitor-branch'+(p.id===selected.id?' active':'')}
       onClick={()=>setActiveId(p.id)}>
       <b>{i+1}. {p.label}</b><small>{p.address||p.lat.toFixed(5)+', '+p.lng.toFixed(5)}</small>
     </button>)}
   </div>
   <a className="button" href={`https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lng}`}
      target="_blank" rel="noreferrer">{labels.directions} ↗</a>
 </div>;
}
export function VenueCatalogMap({venues,selected,onPlace,lang,hotel,icons}:{
 /** The pins carry the picture of the place's subcategory instead of a number; admins may have set own pictures. */
 icons?:readonly {category:string;id:string;icon?:string;labels?:Partial<Record<Lang,string>>}[];
 hotel?:{name:string;lat:number;lng:number}|null;
 venues:Venue[];selected:Venue;onPlace:(venue:Venue)=>void;lang?:Lang
}){
 const pins=venues.flatMap(venue=>venueLocations(venue).map(point=>({
   ...point,id:venue.id+'::'+point.id,label:venue.name+' · '+point.label
 })));
 const first=venueLocations(selected)[0];
 const active=selected.id+'::'+first.id;
 const pictures=icons&&Object.fromEntries(venues.flatMap(v=>{const src=placeIcon(v,icons);return venueLocations(v).map(p=>[v.id+'::'+p.id,src])}));
 return <VenueGeoMap points={pins} activeId={active} pictures={pictures}
   onSelect={id=>{
     const venue=venues.find(v=>id.startsWith(v.id+'::'));
     if(venue)onPlace(venue);
   }} height={510} lang={lang} wheelZoom
   marks={hotel?[{id:'hotel',kind:'home',label:hotel.name,lat:hotel.lat,lng:hotel.lng}]:undefined}/>;
}
