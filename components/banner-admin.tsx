'use client';
import {useState} from 'react';
import {Check,EyeOff,Loader2,Pencil,Plus,Trash2,X} from 'lucide-react';
import {CoverPicker,LangTexts} from '@/components/admin-content';
import {Input} from '@/components/ui/input';
import {at} from '@/lib/admin-i18n';
import {bannerText,type Banner} from '@/lib/banners';
import {istanbulDate,type AppState,type Lang} from '@/lib/model';

type Mutate=(action:string,data:unknown,quiet?:boolean)=>Promise<Record<string,unknown>|undefined>;
type Draft=Pick<Banner,'venueId'|'title'|'text'|'image'|'from'|'until'|'version'>&{id?:string};
const later=(day:string,n:number)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);

/** Partners write banners for their own places; admins approve them and can write one for any place. */
export function BannerManager({state,lang,t,mutate,busy,admin}:{state:AppState;lang:Lang;t:(k:string)=>string;mutate:Mutate;busy:boolean;admin:boolean}){
 const today=istanbulDate(),[draft,setDraft]=useState<Draft|null>(null),[confirm,setConfirm]=useState('');
 const places=state.venues.filter(v=>v.status==='published'&&(admin?!v.isDemo:v.ownerId===state.user?.id)),nameOf=(id:string)=>state.venues.find(v=>v.id===id)?.name||'—';
 const rank={pending:0,published:1,rejected:2,archived:3},list=[...(state.banners||[])].sort((a,b)=>rank[a.status]-rank[b.status]);
 const venue=draft&&places.find(v=>v.id===draft.venueId),picture=draft?.image||venue?.image||'';
 const ready=!!draft&&!!venue&&!!picture&&!/^https:/.test(picture)&&Object.values(draft.title).some(v=>v?.trim())&&draft.until>=draft.from;
 async function save(e:React.FormEvent){e.preventDefault();if(ready&&await mutate('saveBanner',{...draft,image:picture}))setDraft(null)}
 const status=(b:Banner)=>b.status==='published'&&b.until<today?'ended':b.status==='published'&&b.from>today?'planned':b.status;
 return <section className="panel banner-admin">
  <header><div><h2>{at('banners',lang)}</h2><p className="subtitle">{at(admin?'banners_admin_text':'banners_text',lang)}</p></div>
   {!draft&&<button className="button primary" disabled={!places.length} onClick={()=>setDraft({venueId:places[0].id,title:{},text:{},image:'',from:today,until:later(today,14),version:0})}><Plus size={16}/>{at('banner_new',lang)}</button>}</header>
  {!places.length&&<p className="hint-line">{at('banner_need_place',lang)}</p>}
  {draft&&<form onSubmit={save}>
   <label className="field"><span>{at('banner_place',lang)}</span><select className="banner-select" value={draft.venueId} onChange={e=>setDraft({...draft,venueId:e.target.value,image:''})}>{places.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
   <section className="form-section"><h3>{at('banner_title',lang)}</h3><LangTexts value={draft.title} onChange={title=>setDraft({...draft,title})} lang={lang} max={60} rows={1}/></section>
   <section className="form-section"><h3>{at('banner_text',lang)}</h3><LangTexts value={draft.text} onChange={text=>setDraft({...draft,text})} lang={lang} max={120} rows={1}/></section>
   <div className="banner-dates"><label className="field"><span>{at('banner_from',lang)}</span><Input type="date" required value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value})}/></label>
    <label className="field"><span>{at('banner_until',lang)}</span><Input type="date" required min={draft.from} value={draft.until} onChange={e=>setDraft({...draft,until:e.target.value})}/></label></div>
   <section className="form-section"><h3>{at('banner_image',lang)}</h3><p className="subtle-note">{at('banner_image_note',lang)}</p><CoverPicker value={draft.image} onChange={image=>setDraft({...draft,image})} lang={lang} t={t}/></section>
   {picture&&<div className="banner preview" aria-hidden="true"><img src={picture} alt=""/><span className="banner-text"><b>{bannerText(draft.title,lang)||at('banner_title',lang)}</b><span>{[venue?.name,bannerText(draft.text,lang)].filter(Boolean).join(' · ')}</span></span></div>}
   <div className="form-actions"><button type="button" className="button" onClick={()=>setDraft(null)}>{at('cancel',lang)}</button><button className="button primary" disabled={busy||!ready}>{busy&&<Loader2 size={16} className="spin"/>}{at(admin?'banner_publish':'banner_send',lang)}</button></div>
  </form>}
  {list.map(b=>{const s=status(b);return <article className="banner-row" key={b.id}>
   <img src={b.image} alt=""/><div><b>{bannerText(b.title,lang)}</b><small>{nameOf(b.venueId)} · {b.from} – {b.until}</small><span className={'banner-status '+s}>{at('banner_'+s,lang)}</span></div>
   <div className="row-actions">
    {admin&&b.status!=='published'&&<button className="button small primary" disabled={busy} onClick={()=>void mutate('bannerStatus',{id:b.id,version:b.version,status:'published'})}><Check size={14}/>{at('banner_approve',lang)}</button>}
    {admin&&b.status==='pending'&&<button className="button small" disabled={busy} onClick={()=>void mutate('bannerStatus',{id:b.id,version:b.version,status:'rejected'})}><X size={14}/>{at('banner_reject',lang)}</button>}
    {b.status==='published'&&<button className="icon-button" disabled={busy} title={at('banner_hide',lang)} aria-label={at('banner_hide',lang)} onClick={()=>void mutate('bannerStatus',{id:b.id,version:b.version,status:'archived'})}><EyeOff size={16}/></button>}
    <button className="icon-button" title={t('edit')} aria-label={t('edit')} disabled={!places.some(v=>v.id===b.venueId)} onClick={()=>setDraft({id:b.id,venueId:b.venueId,title:b.title,text:b.text,image:b.image,from:b.from,until:b.until,version:b.version})}><Pencil size={16}/></button>
    {confirm===b.id?<button className="button small danger" disabled={busy} onClick={async()=>{await mutate('deleteBanner',{id:b.id});setConfirm('')}}>{at('confirm_delete',lang)}</button>:<button className="icon-button" title={at('delete',lang)} aria-label={at('delete',lang)} onClick={()=>setConfirm(b.id)}><Trash2 size={16}/></button>}
   </div></article>})}
 </section>;
}
