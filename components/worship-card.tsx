'use client';
import {useState} from 'react';
import {MapPin,Navigation,Footprints,TriangleAlert,Lightbulb,IdCard,Shirt,Camera,DoorOpen,ChevronRight,Route as RouteIcon,Landmark,CalendarClock,Info,Sun,Heart,ExternalLink} from 'lucide-react';
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription} from '@/components/ui/sheet';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import VenueGallery from '@/components/venue-gallery';
import {PhotoCredit} from '@/components/photo-credit';
import {TabIndicator} from '@/components/motion';
import type {Lang,Venue} from '@/lib/model';
import {wt} from '@/lib/worship-i18n';
import {worshipTypeKey,worshipStatusKey,worshipDirectionsUrl,worshipMapUrl,worshipLinks,leadSentence,type WorshipInfo,type WorshipRoute} from '@/lib/worship';

type Translate=(key:string)=>string;

const lead=leadSentence;

export function WorshipTypeBadge({info,lang,className=''}:{info:WorshipInfo;lang:Lang;className?:string}){
 return <span className={'worship-type '+info.group+' '+className}>{wt(worshipTypeKey(info),lang)}</span>;
}

function entryKey(info:WorshipInfo){return 'entry_'+info.entry}

/** Heart for curated places that have their anchor row in the database (shown only to signed-in users). */
export type Favorite={active:boolean;busy?:boolean;toggle:()=>void};
export function FavoriteButton({favorite,lang,name,className=''}:{favorite?:Favorite;lang:Lang;name:string;className?:string}){
 if(!favorite)return null;
 const label=wt(favorite.active?'saved':'save',lang)+' · '+name;
 return <button type="button" className={'guide-favorite'+(favorite.active?' selected':'')+(className?' '+className:'')} aria-pressed={favorite.active} aria-label={label} title={label} disabled={favorite.busy} onClick={favorite.toggle}><Heart size={18} fill={favorite.active?'currentColor':'none'} aria-hidden="true"/></button>;
}

/** Compact row in the "Places of worship" list. Favourites and booking are not offered: these places are not partner listings. */
export function WorshipPlaceCard({v,lang,onOpen,favorite}:{v:Venue;lang:Lang;onOpen:(v:Venue)=>void;favorite?:Favorite}){
 const info=v.worship!;
 return <article className="worship-row">
  <button type="button" className="worship-row-main" onClick={()=>onOpen(v)}>
   <span className="worship-row-thumb"><img src={v.image} alt="" loading="lazy"/></span>
   <span className="worship-row-body">
    <WorshipTypeBadge info={info} lang={lang} className="small"/>
    <b className="worship-row-name">{v.name}</b>
    <span className="worship-row-meta"><span>{v.district}</span><span className={'worship-row-entry '+info.entry}>{wt(entryKey(info),lang)}</span></span>
    <span className="worship-row-lead">{lead(info.history)}</span>
   </span>
  </button>
  <a className="worship-row-directions" href={worshipDirectionsUrl(info)} target="_blank" rel="noreferrer" aria-label={wt('directions',lang)+' · '+v.name} title={wt('directions',lang)}><Navigation size={18} aria-hidden="true"/></a>
  <FavoriteButton favorite={favorite} lang={lang} name={v.name} className="in-row"/>
 </article>;
}

function Warning({info,lang}:{info:WorshipInfo;lang:Lang}){
 const key=info.entry==='outside'?'warn_outside':info.kind==='mosque'?'warn_mosque':info.kind==='synagogue'?(info.entry==='booking'?'warn_synagogue':''):info.daily?'':'warn_church';
 if(!key)return null;
 return <div className={'worship-warning '+info.kind} role="note"><TriangleAlert size={18} aria-hidden="true"/><p>{wt(key,lang)}</p></div>;
}

function Rules({info,lang}:{info:WorshipInfo;lang:Lang}){
 const rules:[typeof Shirt,string][]=info.kind==='mosque'
  ?[[Shirt,'rule_dress_mosque'],[DoorOpen,'rule_shoes'],[Camera,'rule_photo_mosque']]
  :info.kind==='synagogue'
   ?[[IdCard,'rule_id'],[Shirt,'rule_dress_synagogue'],[Camera,'rule_photo_synagogue']]
   :[[Shirt,'rule_dress_church'],[Camera,'rule_service_church'],...(info.passport?[[IdCard,'rule_id'] as [typeof Shirt,string]]:[])];
 return <section className="worship-rules"><h3>{wt('rules_title',lang)}</h3><ul>{rules.map(([Icon,key])=><li key={key}><Icon size={17} aria-hidden="true"/><span>{wt(key,lang)}</span></li>)}</ul></section>;
}

function Fact({label,value}:{label:string;value?:string}){
 if(!value)return null;
 return <div className="worship-fact-row"><span>{label}</span><b>{value}</b></div>;
}

function RouteStops({route,venues,current,lang,onOpen}:{route:WorshipRoute;venues:Venue[];current?:string;lang:Lang;onOpen:(v:Venue)=>void}){
 return <ol className="worship-route-stops">{route.stops.map((id,i)=>{
  const stop=venues.find(v=>v.id===id);
  if(!stop?.worship)return null;
  const here=id===current;
  return <li key={id} className={here?'current':''}>
   <span className={'worship-stop-dot '+stop.worship.group} aria-hidden="true">{i+1}</span>
   {here?<span className="worship-stop-name"><b>{stop.name}</b><small>{wt(worshipTypeKey(stop.worship),lang)}</small></span>
    :<button type="button" className="worship-stop-name" onClick={()=>onOpen(stop)}><b>{stop.name}</b><small>{wt(worshipTypeKey(stop.worship),lang)}</small><ChevronRight size={16} aria-hidden="true"/></button>}
  </li>;
 })}</ol>;
}

function Nearby({v,routes,venues,lang,onOpen}:{v:Venue;routes:WorshipRoute[];venues:Venue[];lang:Lang;onOpen:(v:Venue)=>void}){
 const mine=routes.filter(r=>v.worship?.routes.includes(r.id));
 if(!mine.length)return null;
 return <section className="worship-nearby"><h3><Footprints size={18} aria-hidden="true"/>{wt('nearby_title',lang)}</h3>
  {mine.map(route=><div className="worship-route" key={route.id}>
   <p className="worship-route-name"><b>{route.name}</b><small>{wt('walk',lang,{n:route.minutes})}</small></p>
   <RouteStops route={route} venues={venues} current={v.id} lang={lang} onOpen={onOpen}/>
  </div>)}
 </section>;
}

/** Detail sheet for a place of worship, following the 5-tab layout of the City Guide worship guide. */
export function WorshipSheet({v,lang,t,venues,routes,onOpen,onClose,favorite}:{v:Venue;lang:Lang;t:Translate;venues:Venue[];routes:WorshipRoute[];onOpen:(v:Venue)=>void;onClose:()=>void;favorite?:Favorite}){
 const info=v.worship!;
 const status=info.status||wt(worshipStatusKey(v),lang);
 const group=info.kind==='mosque'?wt('group_'+info.group,lang):'';
 const note=info.textLang==='en'&&lang!=='en'?wt('text_lang_note',lang):'';
 return <Sheet open onOpenChange={open=>!open&&onClose()}><SheetContent className="detail-sheet worship-sheet">
  <SheetHeader><SheetTitle className="brand">City Guide</SheetTitle><SheetDescription>{t('pray')} · {v.city}</SheetDescription></SheetHeader>
  <div className="detail-body">
   <div className="worship-gallery"><VenueGallery venue={v}/><WorshipTypeBadge info={info} lang={lang} className="on-photo"/></div>
   <PhotoCredit v={v}/>
   <div className="detail-heading"><div><h2>{v.name}</h2><p><MapPin size={14}/>{v.district} · {v.city}</p></div><FavoriteButton favorite={favorite} lang={lang} name={v.name}/></div>
   {note&&<p className="worship-lang-note"><Info size={15} aria-hidden="true"/>{note}</p>}
   <Tabs defaultValue="overview" key={v.id}>
    <TabsList className="detail-tabs worship-tabs"><TabIndicator/>
     <TabsTrigger value="overview">{wt('tab_overview',lang)}</TabsTrigger>
     <TabsTrigger value="history">{wt('tab_history',lang)}</TabsTrigger>
     <TabsTrigger value="community">{wt('tab_community',lang)}</TabsTrigger>
     <TabsTrigger value="map">{wt('tab_map',lang)}</TabsTrigger>
     <TabsTrigger value="reviews">{t('reviews')}</TabsTrigger>
    </TabsList>
    <TabsContent value="overview" className="worship-tab">
     <p className="worship-lead">{lead(info.history)}</p>
     <div className="worship-chips">
      <span className="worship-chip status"><CalendarClock size={14} aria-hidden="true"/>{status}</span>
      {group&&<span className="worship-chip"><Landmark size={14} aria-hidden="true"/>{group}</span>}
      {info.seasonal&&<span className="worship-chip"><Sun size={14} aria-hidden="true"/>{wt('seasonal',lang)}</span>}
     </div>
     <Warning info={info} lang={lang}/>
     <Rules info={info} lang={lang}/>
     <div className="worship-tip"><Lightbulb size={18} aria-hidden="true"/><div><b>{wt('tip',lang)}</b><p>{info.tips}</p></div></div>
     <Nearby v={v} routes={routes} venues={venues} lang={lang} onOpen={onOpen}/>
     <p className="subtle-note">{wt('check_note',lang)}</p>
    </TabsContent>
    <TabsContent value="history" className="worship-tab">
     <div className="worship-facts"><Fact label={wt('year',lang)} value={info.year}/><Fact label={wt('architect',lang)} value={info.architect}/><Fact label={wt('rite',lang)} value={info.rite}/></div>
     <p className="detail-description">{info.history}</p>
    </TabsContent>
    <TabsContent value="community" className="worship-tab">
     <div className="worship-facts"><Fact label={wt('rite',lang)} value={info.rite}/><Fact label={wt('status',lang)} value={status}/></div>
     <p className="detail-description">{info.community}</p>
    </TabsContent>
    <TabsContent value="map" className="worship-tab">
     <div className="worship-facts"><Fact label={wt('district',lang)} value={v.district}/></div>
     <div className="worship-tip"><MapPin size={18} aria-hidden="true"/><div><b>{wt('tip',lang)}</b><p>{info.tips}</p></div></div>
     <a className="button worship-map-button" href={worshipMapUrl(info)} target="_blank" rel="noreferrer"><MapPin size={17} aria-hidden="true"/>{wt('open_maps',lang)}</a>
     <p className="subtle-note">{wt('coords_note',lang)}</p>
    </TabsContent>
    <TabsContent value="reviews" className="worship-tab">
     <div className="empty-state"><h3>{t('noReviews')}</h3></div>
    </TabsContent>
   </Tabs>
  </div>
  <div className="detail-bottom worship-bottom">
   <div><strong className={'worship-entry '+info.entry}>{wt(entryKey(info),lang)}</strong>{info.passport&&<small>{wt('passport',lang)}</small>}</div>
   <div className="worship-bottom-actions">
    {worshipLinks(v).map(link=><a key={link.key} className="button" href={link.href} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true"/>{wt(link.key,lang)}</a>)}
    <a className="button primary" href={worshipDirectionsUrl(info)} target="_blank" rel="noreferrer"><Navigation size={17} aria-hidden="true"/>{wt('directions',lang)}</a>
   </div>
  </div>
 </SheetContent></Sheet>;
}

/** The five multi-faith walking routes, shown above the "Places of worship" list. */
export function WorshipRoutes({routes,venues,lang,onOpen}:{routes:WorshipRoute[];venues:Venue[];lang:Lang;onOpen:(v:Venue)=>void}){
 const [open,setOpen]=useState<WorshipRoute|null>(null);
 if(!routes.length)return null;
 return <section className="worship-routes" aria-labelledby="worship-routes-title">
  <div className="worship-routes-heading"><h2 id="worship-routes-title"><RouteIcon size={18} aria-hidden="true"/>{wt('routes_title',lang)}</h2><p>{wt('routes_text',lang)}</p></div>
  <div className="worship-routes-row">{routes.map(route=>{
   const groups=route.stops.map(id=>venues.find(v=>v.id===id)?.worship?.group).filter(Boolean) as string[];
   return <button type="button" key={route.id} className="worship-route-card" onClick={()=>setOpen(route)}>
    <b>{route.name}</b>
    <span className="worship-route-meta"><Footprints size={14} aria-hidden="true"/>{wt('walk',lang,{n:route.minutes})} · {wt('stops',lang,{n:route.stops.length})}</span>
    <span className="worship-route-dots" aria-hidden="true">{groups.map((g,i)=><i key={i} className={'worship-stop-dot '+g}/>)}</span>
   </button>;
  })}</div>
  <Dialog open={!!open} onOpenChange={o=>!o&&setOpen(null)}><DialogContent className="worship-route-dialog">
   {open&&<><DialogHeader><DialogTitle>{open.name}</DialogTitle><DialogDescription>{wt('walk',lang,{n:open.minutes})} · {wt('stops',lang,{n:open.stops.length})}</DialogDescription></DialogHeader>
   <RouteStops route={open} venues={venues} lang={lang} onOpen={v=>{setOpen(null);onOpen(v)}}/></>}
  </DialogContent></Dialog>
 </section>;
}
