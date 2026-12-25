'use client';
import {useState} from 'react';
import {BedDouble,CheckCircle2,ExternalLink,Loader2,Pencil,Plus,QrCode,Utensils} from 'lucide-react';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {Textarea} from '@/components/ui/textarea';
import VenueGeoMap from '@/components/venue-geo-map';
import {at} from '@/lib/admin-i18n';
import {hotelUrl,type Hotel} from '@/lib/hotels';
import type {AppState,Lang,Venue} from '@/lib/model';

type Mutate=(action:string,data:unknown,quiet?:boolean)=>Promise<Record<string,any>|undefined>;
type Draft=Pick<Hotel,'version'|'active'|'name'|'address'|'district'|'phone'|'note'>&{id?:string;lat:number|null;lng:number|null};
const empty:Draft={version:0,active:true,name:'',address:'',district:'',phone:'',note:'',lat:null,lng:null};

/** Hotels with a QR code at the reception, and who may open the menus behind the table codes. */
export function QrPage({state,lang,t,mutate,busy,onQr,onMenuQr}:{state:AppState;lang:Lang;t:(k:string)=>string;mutate:Mutate;busy:boolean;onQr:(h:Hotel)=>void;onMenuQr:(v:Venue)=>void}){
 const [editing,setEditing]=useState<Draft|null>(null);
 const hotels=state.hotels||[],menus=state.venues.filter(v=>!v.isDemo&&v.services?.length&&v.status!=='archived');
 return <>
  <div className="page-title"><div><p className="eyebrow">CITY GUIDE</p><h1>{at('qr',lang)}</h1><p className="subtitle">{at('qr_text',lang)}</p></div>
   <button className="button primary" onClick={()=>setEditing(empty)}><Plus size={18}/>{at('hotel_add',lang)}</button></div>
  <section className="panel"><div className="section-title"><h2><BedDouble size={20}/> {at('hotels',lang)}</h2><span className="result-count">{hotels.length}</span></div>
   {hotels.length?<div className="qr-hotels">{hotels.map(h=><article key={h.id} className={'qr-hotel'+(h.active?'':' off')}>
     <div className="qr-hotel-copy"><h3>{h.name}{!h.active&&<span className="badge hidden">{at('hotel_off',lang)}</span>}</h3><p>{[h.address,h.district].filter(Boolean).join(' · ')}</p><a className="text-button" href={hotelUrl(h.code)} target="_blank" rel="noreferrer">{hotelUrl(h.code).replace('https://','')}<ExternalLink size={13}/></a></div>
     <dl><div><dt>{at('hotel_opens',lang)}</dt><dd>{h.opens}</dd></div><div><dt>{at('hotel_signins',lang)}</dt><dd>{h.signins}</dd></div><div><dt>{at('hotel_langs',lang)}</dt><dd>{h.langs.slice(0,4).map(l=>l.lang.toUpperCase()+' '+l.n).join(' · ')||'—'}</dd></div></dl>
     <div className="qr-hotel-actions"><button className="button small primary" disabled={!h.active} onClick={()=>onQr(h)}><QrCode size={15}/>{at('qr_show',lang)}</button><button className="button small" onClick={()=>setEditing(h)}><Pencil size={15}/>{t('edit')}</button></div>
    </article>)}</div>:<div className="empty-state"><BedDouble size={32}/><h3>{at('hotels_none',lang)}</h3><p>{at('hotels_none_text',lang)}</p></div>}
   <p className="subtle-note">{at('hotel_stats_note',lang)}</p></section>
  <section className="panel"><div className="section-title"><h2><Utensils size={20}/> {at('table_menus',lang)}</h2><span className="result-count">{menus.length}</span></div>
   <label className="switch-label qr-access"><Switch checked={!!state.menuPublic} disabled={busy} onCheckedChange={open=>void mutate('menuAccess',{open})}/><span><b>{at('menu_public',lang)}</b><small>{at(state.menuPublic?'menu_public_on':'menu_public_off',lang)}</small></span></label>
   {menus.length>0&&<div className="qr-menus">{menus.map(v=><button type="button" key={v.id} className="button small" onClick={()=>onMenuQr(v)}><QrCode size={15}/>{v.name}</button>)}</div>}</section>
  {editing&&<HotelEditor draft={editing} lang={lang} busy={busy} mutate={mutate} onClose={()=>setEditing(null)}/>}
 </>;
}
function HotelEditor({draft,lang,busy,mutate,onClose}:{draft:Draft;lang:Lang;busy:boolean;mutate:Mutate;onClose:()=>void}){
 const [h,setH]=useState(draft);
 const placed=h.lat!==null&&h.lng!==null;
 async function save(e:React.FormEvent){
  e.preventDefault();
  if(!placed)return;
  const r=await mutate('saveHotel',{...(h.id?{id:h.id}:{}),version:h.version,active:h.active,name:h.name,address:h.address,district:h.district,phone:h.phone,note:h.note,lat:h.lat,lng:h.lng});
  if(r)onClose();
 }
 const field=(label:string,node:React.ReactNode,className='')=><label className={'field '+className}><span>{label}</span>{node}</label>;
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="editor-dialog">
  <DialogHeader><DialogTitle>{at(h.id?'hotel_edit':'hotel_add',lang)}</DialogTitle><DialogDescription>{at('hotel_form_text',lang)}</DialogDescription></DialogHeader>
  <form onSubmit={save}><div className="editor-scroll"><div className="form-grid">
   {field(at('hotel_name',lang),<Input required minLength={2} maxLength={120} value={h.name} onChange={e=>setH({...h,name:e.target.value})}/>,'full')}
   {field(at('hotel_address',lang),<Input required minLength={5} maxLength={300} placeholder="Divanyolu Cad. No: 12, Binbirdirek Mah." value={h.address} onChange={e=>setH({...h,address:e.target.value})}/>,'full')}
   {field(at('hotel_district',lang),<Input maxLength={80} placeholder="Fatih" value={h.district} onChange={e=>setH({...h,district:e.target.value})}/>)}
   {field(at('hotel_phone',lang),<Input type="tel" maxLength={40} pattern="[+0-9 ()\-]*" placeholder="+90 212 …" value={h.phone} onChange={e=>setH({...h,phone:e.target.value})}/>)}
   <div className="full"><p className={'qr-point'+(placed?' placed':'')}>{at(placed?'hotel_point_set':'hotel_point',lang)}</p>
    <VenueGeoMap points={placed?[{id:'hotel',label:h.name,address:h.address,lat:h.lat!,lng:h.lng!}]:[]} activeId="hotel" center={{lat:h.lat??41.0082,lng:h.lng??28.9784}} lang={lang} height={260}
     onPick={p=>setH({...h,lat:Math.round(p.lat*1e6)/1e6,lng:Math.round(p.lng*1e6)/1e6})}/></div>
   {field(at('internal_note',lang),<Textarea rows={2} maxLength={500} value={h.note} onChange={e=>setH({...h,note:e.target.value})}/>,'full')}
   <label className="switch-label full"><Switch checked={h.active} onCheckedChange={active=>setH({...h,active})}/>{at(h.active?'hotel_on':'hotel_off',lang)}</label>
  </div></div>
  <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>{at('cancel',lang)}</button><button className="button primary" disabled={busy||!placed}>{busy?<Loader2 size={16} className="spin"/>:<CheckCircle2 size={16}/>}{at('save',lang)}</button></div>
  </form></DialogContent></Dialog>;
}
