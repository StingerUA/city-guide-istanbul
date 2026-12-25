'use client';
import {useEffect,useState} from 'react';
import {Loader2,RefreshCw} from 'lucide-react';
import {isRtl,type Lang,type Service,type Venue} from '@/lib/model';
import type {MenuData} from '@/lib/hotels-server';
import {menuGroups,menuPrice,menuText} from '@/lib/menu-draft';
import {translate} from '@/lib/i18n';
import {qt} from '@/lib/qr-i18n';

/** Dishes under their headings in the reader's language; the printed name stays below it, for ordering and for the bill. */
export function MenuList({services,money,lang}:{services:Service[];money:Venue['currency'];lang:Lang}){
 const groups=menuGroups(services);
 return <div className="menu-list">{groups.map((g,i)=><section key={g.key||i} id={'menu-'+i}>
  {g.key&&<h3>{menuText(g.title,lang)}</h3>}
  <ul>{g.items.map(s=>{const name=menuText(s.name,lang),original=s.name.tr;return <li key={s.id}>
   {s.image&&<img src={s.image} alt="" loading="lazy"/>}
   <span className="menu-name"><b dir={isRtl(lang)&&s.name[lang]?'rtl':undefined}>{name}</b>{original&&original!==name&&<small lang="tr" dir="ltr">{original}</small>}</span>
   <strong>{s.price>0?menuPrice(s.price,money,lang):qt('menu_ask',lang)}</strong>
  </li>})}</ul>
 </section>)}</div>;
}
/** The menu tab of a place: the catalogue carries only the length of a menu, the dishes load here. */
export function VenueMenu({venue,lang}:{venue:Venue;lang:Lang}){
 const [menu,setMenu]=useState<Pick<MenuData,'services'|'currency'>|null>(venue.services.length?venue:null);const [failed,setFailed]=useState(false);const [n,setN]=useState(0);
 useEffect(()=>{
  if(venue.services.length){setMenu(venue);return}
  let live=true;setFailed(false);
  fetch('/api/menu?venue='+encodeURIComponent(venue.id),{cache:'no-store'}).then(async r=>{if(!r.ok)throw new Error();const d=await r.json() as MenuData;if(live)setMenu(d)}).catch(()=>{if(live)setFailed(true)});
  return()=>{live=false};
 },[venue,n]);
 if(menu)return <><MenuList services={menu.services} money={menu.currency} lang={lang}/><p className="subtle-note">{qt('menu_note',lang)}</p></>;
 return failed?<div className="menu-wait"><p>{qt('menu_error',lang)}</p><button type="button" className="button small" onClick={()=>setN(x=>x+1)}><RefreshCw size={15}/>{translate('retry',lang)}</button></div>
  :<div className="menu-wait" role="status"><Loader2 size={22} className="spin"/></div>;
}
