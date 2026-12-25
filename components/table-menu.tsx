'use client';
import {Compass} from 'lucide-react';
import {LangSelect} from '@/components/lang-select';
import {MenuList} from '@/components/menu-list';
import {usePageLang} from '@/components/use-page-lang';
import type {MenuData} from '@/lib/hotels-server';
import {menuGroups,menuText} from '@/lib/menu-draft';
import {locale,type Lang} from '@/lib/model';
import {qt} from '@/lib/qr-i18n';
import {gt} from '@/lib/guest-i18n';

/** The page behind the QR code on a restaurant table (/m/<venue>). `locked`: the visitor has to sign in first. */
export function TableMenu({id,menu,locked,firstLang}:{id:string;menu:MenuData|null;locked:boolean;firstLang:Lang}){
 const [lang,setLang]=usePageLang(firstLang);
 const auth=(mode:string)=>'/signin?'+mode+'return_to='+encodeURIComponent('/m/'+id)+'&lang='+lang;
 const groups=menu?menuGroups(menu.services).filter(g=>g.key):[];
 return <main className="scan-page">
  <header className="scan-head"><a className="scan-brand" href="/tourist">City Guide</a><LangSelect lang={lang} onChange={setLang}/></header>
  {locked?<section className="scan-off"><h1>{qt('menu_locked',lang)}</h1><p>{qt('menu_locked_text',lang)}</p><div className="scan-row"><a className="button primary" href={auth('mode=signup&')}>{gt('guest_signup',lang)}</a><a className="button" href={auth('')}>{gt('guest_signin',lang)}</a></div></section>
  :!menu?<section className="scan-off"><h1>{qt('menu_off',lang)}</h1><p>{qt('menu_off_text',lang)}</p><a className="button" href="/tourist"><Compass size={18} aria-hidden="true"/>{qt('open_guide',lang)}</a></section>
  :<><div className="scan-title"><h1>{menu.name}</h1><p>{qt('menu',lang)} · {qt('menu_updated',lang,{date:new Date(menu.updatedAt).toLocaleDateString(locale[lang],{timeZone:'Europe/Istanbul'})})}</p></div>
   {groups.length>2&&<nav className="menu-jump" aria-label={qt('menu',lang)}>{menuGroups(menu.services).map((g,i)=>g.key&&<a key={g.key} href={'#menu-'+i}>{menuText(g.title,lang)}</a>)}</nav>}
   <MenuList services={menu.services} money={menu.currency} lang={lang}/>
   <p className="scan-note">{qt('menu_note',lang)}</p></>}
 </main>;
}
