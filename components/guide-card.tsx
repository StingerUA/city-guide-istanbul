'use client';
import {MapPin,Navigation,Lightbulb,Phone,ExternalLink,DoorOpen,TriangleAlert,Info} from 'lucide-react';
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription} from '@/components/ui/sheet';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import VenueGallery from '@/components/venue-gallery';
import {VenueVideo} from '@/components/photo-credit';
import {TabIndicator} from '@/components/motion';
import {RatingBadge,ReviewLine,ReviewsPanel} from '@/components/reviews';
import {FavoriteButton,type Favorite} from '@/components/worship-card';
import type {Lang,Venue} from '@/lib/model';
import {wt} from '@/lib/worship-i18n';
import {worshipDirectionsUrl,worshipMapUrl,leadSentence} from '@/lib/worship';
import {subcategories,subcategoryLabel} from '@/lib/catalog-design';
import type {GuideInfo} from '@/lib/guide';

type Translate=(key:string)=>string;

const lead=leadSentence;
/** Entries such as the 112 line or the on-duty pharmacy service have no single address. */
function hasPlace(info:GuideInfo){return !/geneli$/.test(info.districtTr)}
function mapsTarget(info:GuideInfo){return {nameTr:info.nameTr,districtTr:info.address||info.districtTr}}
function typeLabel(v:Venue,lang:Lang,t:Translate){
 const sub=(subcategories[v.category]||[]).find(s=>s.id===v.subcategory);
 return sub?subcategoryLabel(sub,lang):t(v.category);
}
function phoneLabel(phone:string){
 const m=/^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
 return m?`+90 ${m[1]} ${m[2]} ${m[3]} ${m[4]}`:phone;
}
function entryChip(info:GuideInfo,lang:Lang){
 if(info.entry==='free')return {cls:'free',text:wt('entry_free',lang)};
 if(info.entry==='ticket')return {cls:'ticket',text:wt('entry_ticket_simple',lang)};
 return null;
}

export function GuideTypeBadge({v,lang,t,className=''}:{v:Venue;lang:Lang;t:Translate;className?:string}){
 return <span className={'worship-type guide-'+v.category+' '+className}>{typeLabel(v,lang,t)}</span>;
}

/** Row in the history, museum, nature, shopping and nearby-help lists (same layout as places of worship). */
export function GuidePlaceCard({v,lang,t,onOpen,favorite}:{v:Venue;lang:Lang;t:Translate;onOpen:(v:Venue)=>void;favorite?:Favorite}){
 const info=v.place!;
 const chip=entryChip(info,lang);
 return <article className={'worship-row guide-row guide-'+v.category}>
  <button type="button" className="worship-row-main" onClick={()=>onOpen(v)}>
   <span className="worship-row-thumb"><img src={v.image} alt="" loading="lazy"/></span>
   <span className="worship-row-body">
    <GuideTypeBadge v={v} lang={lang} t={t} className="small"/>
    <b className="worship-row-name">{v.name}</b>
    <span className="worship-row-meta"><RatingBadge id={v.id}/><span>{v.district}</span>{chip&&<span className={'worship-row-entry '+chip.cls}>{chip.text}</span>}{info.phone&&<span className="worship-row-entry phone">{phoneLabel(info.phone)}</span>}</span>
    <span className="worship-row-lead">{lead(info.about)}</span>
   </span>
  </button>
  {info.phone
   ?<a className="worship-row-directions call" href={'tel:'+info.phone} aria-label={wt('call',lang)+' · '+v.name} title={wt('call',lang)}><Phone size={18} aria-hidden="true"/></a>
   :hasPlace(info)?<a className="worship-row-directions" href={worshipDirectionsUrl(mapsTarget(info))} target="_blank" rel="noreferrer" aria-label={wt('directions',lang)+' · '+v.name} title={wt('directions',lang)}><Navigation size={18} aria-hidden="true"/></a>
   :info.website?<a className="worship-row-directions" href={info.website} target="_blank" rel="noreferrer" aria-label={wt('website',lang)+' · '+v.name} title={wt('website',lang)}><ExternalLink size={18} aria-hidden="true"/></a>:null}
  <FavoriteButton favorite={favorite} lang={lang} name={v.name} className="in-row"/>
 </article>;
}

export function GuideSheet({v,lang,t,onClose,favorite,onOpenRelated}:{v:Venue;lang:Lang;t:Translate;onClose:()=>void;favorite?:Favorite;onOpenRelated?:(id:string)=>void}){
 const info=v.place!;
 const chip=entryChip(info,lang);
 const located=hasPlace(info);
 const note=info.textLang==='en'&&lang!=='en'?wt('text_lang_note',lang):'';
 return <Sheet open onOpenChange={open=>!open&&onClose()}><SheetContent className="detail-sheet worship-sheet guide-sheet">
  <SheetHeader><SheetTitle className="brand">City Guide</SheetTitle><SheetDescription>{t(v.category)} · {v.city}</SheetDescription></SheetHeader>
  <div className="detail-body">
   <div className="worship-gallery"><VenueGallery venue={v}/><GuideTypeBadge v={v} lang={lang} t={t} className="on-photo"/></div>
   <VenueVideo v={v}/>
   <div className="detail-heading"><div><h2>{v.name}</h2><p><MapPin size={14}/>{info.address||v.district+(located?' · '+v.city:'')}</p></div><FavoriteButton favorite={favorite} lang={lang} name={v.name}/></div>
   <ReviewLine v={v}/>
   {note&&<p className="worship-lang-note"><Info size={15} aria-hidden="true"/>{note}</p>}
   <Tabs defaultValue="overview" key={v.id}>
    <TabsList className="detail-tabs worship-tabs">
     <TabIndicator/>
     <TabsTrigger value="overview">{wt('tab_overview',lang)}</TabsTrigger>
     {located&&<TabsTrigger value="map">{wt('tab_map',lang)}</TabsTrigger>}
     <TabsTrigger value="reviews">{t('reviews')}</TabsTrigger>
    </TabsList>
    <TabsContent value="overview" className="worship-tab">
     <p className="worship-lead">{info.about}</p>
     {!!info.facts?.length&&<div className="worship-facts guide-facts">{info.facts.map((fact,index)=><div className="worship-fact-row" key={fact.label+'-'+index}><span>{fact.label}</span>{fact.relatedPlaceId&&onOpenRelated?<button type="button" className="text-button" onClick={()=>onOpenRelated(fact.relatedPlaceId!)}>{fact.value}</button>:<b>{fact.value}</b>}</div>)}</div>}
     {(chip||info.phone)&&<div className="worship-chips">
      {chip&&<span className={'worship-chip '+(chip.cls==='free'?'status':'')}><DoorOpen size={14} aria-hidden="true"/>{chip.text}</span>}
      {info.phone&&<a className="worship-chip phone" href={'tel:'+info.phone}><Phone size={14} aria-hidden="true"/>{phoneLabel(info.phone)}</a>}
     </div>}
     {v.category==='emergency'&&v.id!=='g-acil-112'&&v.subcategory!=='info'&&v.subcategory!=='consulate'&&<div className="worship-warning emergency" role="note"><TriangleAlert size={18} aria-hidden="true"/><p>{wt('emergency_note',lang)}</p></div>}
     <div className="worship-tip"><Lightbulb size={18} aria-hidden="true"/><div><b>{wt('tip',lang)}</b><p>{info.tip}</p></div></div>
     {v.category!=='emergency'&&<p className="subtle-note">{wt('check_note',lang)}</p>}
    </TabsContent>
    {located&&<TabsContent value="map" className="worship-tab">
     <div className="worship-facts"><div className="worship-fact-row"><span>{wt('district',lang)}</span><b>{v.district}</b></div></div>
     <a className="button worship-map-button" href={worshipMapUrl(mapsTarget(info))} target="_blank" rel="noreferrer"><MapPin size={17} aria-hidden="true"/>{wt('open_maps',lang)}</a>
     {!(v.lat||v.lng)&&<p className="subtle-note">{wt('coords_note',lang)}</p>}
    </TabsContent>}
    <TabsContent value="reviews" className="worship-tab">
     <ReviewsPanel v={v}/>
    </TabsContent>
   </Tabs>
  </div>
  <div className="detail-bottom worship-bottom">
   <div>{chip?<strong className={'worship-entry '+chip.cls}>{chip.text}</strong>:<strong>{typeLabel(v,lang,t)}</strong>}</div>
   <div className="worship-bottom-actions">
    {info.website&&<a className="button" href={info.website} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true"/>{wt('website',lang)}</a>}
    {info.phone
     ?<a className="button primary" href={'tel:'+info.phone}><Phone size={17} aria-hidden="true"/>{wt('call',lang)} {info.phone.length<6?info.phone:''}</a>
     :located&&<a className="button primary" href={worshipDirectionsUrl(mapsTarget(info))} target="_blank" rel="noreferrer"><Navigation size={17} aria-hidden="true"/>{wt('directions',lang)}</a>}
   </div>
  </div>
 </SheetContent></Sheet>;
}
