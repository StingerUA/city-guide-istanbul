'use client';
import {useMemo,useState} from 'react';
import {ArrowDown,ArrowUp,CheckCircle2,ExternalLink,ImagePlus,Loader2,MapPin,Pencil,Search,ShieldCheck,Trash2,Upload,Map as MapIcon,LayoutGrid,ChevronRight} from 'lucide-react';
import {toast} from 'sonner';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Switch} from '@/components/ui/switch';
import VenueGeoMap from '@/components/venue-geo-map';
import {categories as allCategories,categoryImages,istanbulDate,languageOptions,searchText,type AppState,type Lang,type Venue} from '@/lib/model';
import {cityConfigs,categoryConfigs,subcategoryConfigs,categoryLabelOverride,provinceOf,regions,cityStatuses,type CityConfig,type CategoryConfig,type SubcategoryConfig,type CityStatus} from '@/lib/content-config';
import {subcategories as baseSubcategories,subcategoryIconPath,subcategoryLabel,matchesSubcategory} from '@/lib/catalog-design';
import {issuesOf,issueKinds,sourceOf,sourceKinds,checkedOn,type Issue,type DataSource} from '@/lib/data-quality';
import {at} from '@/lib/admin-i18n';
import {translate} from '@/lib/i18n';

type Translate=(key:string)=>string;
type Mutate=(action:string,data:unknown,quiet?:boolean)=>Promise<Record<string,any>|undefined>;
type Base={state:AppState;lang:Lang;t:Translate;mutate:Mutate;busy:boolean};

const placeholder=(image:string)=>!image||image.startsWith('/images/worship/')||image.startsWith('/images/categories/');
function shortDate(value:string,lang:Lang){
 if(!value)return '—';
 const d=new Date(value.length===10?value+'T12:00:00Z':value);
 return isNaN(d.getTime())?'—':new Intl.DateTimeFormat(lang==='ru'?'ru-RU':lang==='en'?'en-GB':'tr-TR',{day:'2-digit',month:'2-digit',year:'numeric'}).format(d);
}
async function uploadImage(file:File){
 const form=new FormData();form.append('file',file);
 const r=await fetch('/api/upload',{method:'POST',body:form});
 const d=await r.json() as {url?:string;error?:string};
 if(!r.ok||!d.url)throw new Error(d.error||'invalid_image');
 return d.url;
}
function Title({title,text,action}:{title:string;text:string;action?:React.ReactNode}){
 return <div className="page-title"><div><p className="eyebrow">CITY GUIDE</p><h1>{title}</h1><p className="subtitle">{text}</p></div>{action}</div>;
}
function Field({label,children,className=''}:{label:string;children:React.ReactNode;className?:string}){
 return <label className={'field '+className}><span>{label}</span>{children}</label>;
}
function CoverPicker({value,onChange,lang,t}:{value:string;onChange:(v:string)=>void;lang:Lang;t:Translate}){
 const [loading,setLoading]=useState(false);
 async function pick(e:React.ChangeEvent<HTMLInputElement>){
  const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;
  setLoading(true);
  try{onChange(await uploadImage(file))}catch(err){toast.error(t(err instanceof Error?err.message:'invalid_image'))}finally{setLoading(false)}
 }
 return <div className="cover-picker">
  {value?<img src={value} alt=""/>:<div className="cover-empty"><ImagePlus size={28} aria-hidden="true"/></div>}
  <div className="cover-actions">
   <label className="button small">{loading?<Loader2 size={15} className="spin"/>:<Upload size={15}/>}{at('upload',lang)}<input type="file" hidden accept="image/jpeg,image/png,image/webp" disabled={loading} onChange={e=>void pick(e)}/></label>
   {value&&<button type="button" className="text-button danger" onClick={()=>onChange('')}><Trash2 size={15}/>{at('remove',lang)}</button>}
  </div>
 </div>;
}
export function LangTexts({value,onChange,lang,max,rows=4,placeholder:hint}:{value:Partial<Record<Lang,string>>;onChange:(v:Partial<Record<Lang,string>>)=>void;lang:Lang;max:number;rows?:number;placeholder?:(l:Lang)=>string}){
 const [current,setCurrent]=useState<Lang>(lang);
 return <div className="lang-texts">
  <div className="lang-chips" role="tablist">{languageOptions.map(o=><button type="button" role="tab" aria-selected={current===o.value} key={o.value} className={(current===o.value?'active ':'')+(value[o.value]?.trim()?'filled':'')} onClick={()=>setCurrent(o.value)}>{o.value.toUpperCase()}</button>)}</div>
  {rows>1?<Textarea rows={rows} maxLength={max} value={value[current]||''} placeholder={hint?.(current)} onChange={e=>onChange({...value,[current]:e.target.value})} dir={current==='ar'?'rtl':'ltr'}/>
   :<Input maxLength={max} value={value[current]||''} placeholder={hint?.(current)} onChange={e=>onChange({...value,[current]:e.target.value})} dir={current==='ar'?'rtl':'ltr'}/>}
 </div>;
}
export function StatusPill({status,lang}:{status:CityStatus;lang:Lang}){return <span className={'city-status '+status}>{at('status_'+status,lang)}</span>}

/** Counts per province from the admin's full venue list. */
function cityStats(venues:Venue[]){
 const m=new Map<string,{total:number;live:number;latest:string}>();
 for(const v of venues){
  const p=provinceOf(v.city);if(!p)continue;
  const c=m.get(p.slug)||{total:0,live:0,latest:''};
  c.total++;if(v.status==='published')c.live++;if((v.updatedAt||'')>c.latest)c.latest=v.updatedAt;
  m.set(p.slug,c);
 }
 return m;
}

// ── Cities ─────────────────────────────────────────────────────────────────────────────────────────────
export function CitiesPage({state,lang,t,mutate,busy,setCity,navigate}:Base&{setCity:(c:string)=>void;navigate:(v:string)=>void}){
 const cities=state.cities?.length?state.cities:cityConfigs();
 const [q,setQ]=useState('');const [region,setRegion]=useState('all');const [status,setStatus]=useState('all');
 const [editing,setEditing]=useState<CityConfig|null>(null);
 const stats=useMemo(()=>cityStats(state.venues),[state.venues]);
 const names=new Map((state.users||[]).map(u=>[u.id,u.name]));
 // Live cities first, then those in preparation (most content first), closed ones last; plate code breaks ties.
 const rank:Record<CityStatus,number>={active:0,soon:1,hidden:2};
 const list=cities.filter(c=>(region==='all'||c.region===region)&&(status==='all'||c.status===status)&&searchText(c.name+' '+c.code).includes(searchText(q)))
  .sort((a,b)=>rank[a.status]-rank[b.status]||(stats.get(b.slug)?.total||0)-(stats.get(a.slug)?.total||0)||a.code-b.code);
 const count=(s:CityStatus)=>cities.filter(c=>c.status===s).length;
 return <>
  <Title title={at('cities',lang)} text={at('cities_text',lang)}/>
  <div className="stats-grid">{([['active','active_cities'],['soon','soon_cities'],['hidden','hidden_cities']] as const).map(([s,key])=><button type="button" className={'stat-card stat-button'+(status===s?' selected':'')} key={s} onClick={()=>setStatus(status===s?'all':s)}><div className="stat-top"><span>{at(key,lang)}</span><MapIcon size={20}/></div><strong>{count(s)}</strong><small>{at('of81',lang)}</small></button>)}
   <div className="stat-card"><div className="stat-top"><span>{at('places',lang)}</span><MapPin size={20}/></div><strong>{state.venues.length}</strong><small>{at('published_count',lang,{n:state.venues.filter(v=>v.status==='published').length})}</small></div></div>
  <div className="filters">
   <div className="search-input"><Search size={18}/><Input placeholder={at('search_city',lang)} value={q} onChange={e=>setQ(e.target.value)} aria-label={at('search_city',lang)}/></div>
   <select className="native-select" value={region} onChange={e=>setRegion(e.target.value)} aria-label={at('region',lang)}><option value="all">{at('all_regions',lang)}</option>{regions.map(r=><option key={r} value={r}>{at('region_'+r,lang)}</option>)}</select>
   <select className="native-select" value={status} onChange={e=>setStatus(e.target.value)} aria-label={at('status',lang)}><option value="all">{at('all_statuses',lang)}</option>{cityStatuses.map(s=><option key={s} value={s}>{at('status_'+s,lang)}</option>)}</select>
  </div>
  <div className="city-grid">{list.map(c=>{const s=stats.get(c.slug);return <article className={'city-card '+c.status} key={c.slug}>
   <div className="city-card-cover">{c.image?<img src={c.image} alt="" loading="lazy"/>:<span className="city-plate">{String(c.code).padStart(2,'0')}</span>}<StatusPill status={c.status} lang={lang}/></div>
   <div className="city-card-body">
    <h3>{c.name}</h3><p>{at('region_'+c.region,lang)}</p>
    <dl><div><dt>{at('places',lang)}</dt><dd>{s?.total||0}</dd></div><div><dt>{at('published_count',lang,{n:''}).trim()}</dt><dd>{s?.live||0}</dd></div><div><dt>{at('last_update',lang)}</dt><dd>{shortDate(c.updatedAt>(s?.latest||'')?c.updatedAt:s?.latest||'',lang)}</dd></div></dl>
    {c.updatedBy&&<small className="muted">{at('by',lang,{name:names.get(c.updatedBy)||'—'})}</small>}
   </div>
   <div className="city-card-actions"><button className="button small" onClick={()=>setEditing(c)}><Pencil size={15}/>{t('edit')}</button>{!!s?.total&&<button className="text-button" onClick={()=>{setCity(c.name);navigate('venues')}}>{at('show_places',lang)}<ChevronRight size={15}/></button>}</div>
  </article>})}</div>
  {editing&&<CityEditor city={editing} lang={lang} t={t} busy={busy} mutate={mutate} onClose={()=>setEditing(null)}/>}
 </>;
}
function CityEditor({city,lang,t,busy,mutate,onClose}:{city:CityConfig;lang:Lang;t:Translate;busy:boolean;mutate:Mutate;onClose:()=>void}){
 const [c,setC]=useState(city);
 async function save(e:React.FormEvent){
  e.preventDefault();
  const r=await mutate('saveCity',{slug:c.slug,status:c.status,version:c.version,lat:Number(c.lat),lng:Number(c.lng),image:c.image,description:c.description,note:c.note});
  if(r)onClose();
 }
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="editor-dialog city-editor">
  <DialogHeader><DialogTitle>{at('edit_city',lang,{name:c.name})}</DialogTitle><DialogDescription>{String(c.code).padStart(2,'0')} · {at('region_'+c.region,lang)}</DialogDescription></DialogHeader>
  <form onSubmit={save}><div className="editor-scroll">
   <fieldset className="status-choice"><legend>{at('status',lang)}</legend>{cityStatuses.map(s=><label key={s} className={c.status===s?'selected':''}><input type="radio" name="city-status" value={s} checked={c.status===s} onChange={()=>setC({...c,status:s})}/><span><b>{at('status_'+s,lang)}</b><small>{at('status_'+s+'_hint',lang)}</small></span></label>)}</fieldset>
   <section className="form-section"><h3>{at('map_centre',lang)}</h3><p className="subtitle">{at('map_centre_hint',lang)}</p>
    <VenueGeoMap points={[{id:'centre',label:c.name,address:'',lat:c.lat,lng:c.lng}]} activeId="centre" onPick={p=>setC({...c,lat:Math.round(p.lat*1e5)/1e5,lng:Math.round(p.lng*1e5)/1e5})} height={240} lang={lang}/>
    <div className="form-grid"><Field label={at('latitude',lang)}><Input type="number" step="0.00001" min={35} max={43} required value={c.lat} onChange={e=>setC({...c,lat:Number(e.target.value)})}/></Field><Field label={at('longitude',lang)}><Input type="number" step="0.00001" min={25} max={45.5} required value={c.lng} onChange={e=>setC({...c,lng:Number(e.target.value)})}/></Field></div>
   </section>
   <section className="form-section"><h3>{at('cover',lang)}</h3><CoverPicker value={c.image} onChange={image=>setC({...c,image})} lang={lang} t={t}/></section>
   <section className="form-section"><h3>{at('description',lang)}</h3><LangTexts value={c.description} onChange={description=>setC({...c,description})} lang={lang} max={2000}/></section>
   <Field label={at('internal_note',lang)} className="full"><Textarea rows={2} maxLength={1000} value={c.note} onChange={e=>setC({...c,note:e.target.value})}/></Field>
  </div>
  <div className="dialog-actions"><small className="muted">{c.version?at('updated',lang)+': '+shortDate(c.updatedAt,lang):at('defaults',lang)}</small><button type="button" className="button" onClick={onClose}>{at('cancel',lang)}</button><button className="button primary" disabled={busy}>{busy?<Loader2 size={16} className="spin"/>:<CheckCircle2 size={16}/>}{at('save',lang)}</button></div>
  </form>
 </DialogContent></Dialog>;
}

// ── Categories ─────────────────────────────────────────────────────────────────────────────────────────
function categoryCover(c:CategoryConfig){return c.image||categoryImages[c.key]||''}
export function CategoriesPage({state,lang,t,mutate,busy}:Base){
 const list=state.categoryConfig?.length?state.categoryConfig:categoryConfigs();
 const [view,setView]=useState<'categories'|'subcategories'>('categories');
 const [editing,setEditing]=useState<CategoryConfig|null>(null);
 const counts=useMemo(()=>{const m=new Map<string,number>();for(const v of state.venues)m.set(v.category,(m.get(v.category)||0)+1);return m},[state.venues]);
 function move(index:number,step:number){
  const keys=list.map(c=>c.key);const target=index+step;if(target<0||target>=keys.length)return;
  [keys[index],keys[target]]=[keys[target],keys[index]];
  void mutate('categoryOrder',{keys},true);
 }
 return <>
  <Title title={at('categories',lang)} text={at('categories_text',lang)}/>
  <div className="category-admin-switcher" role="tablist" aria-label={at('categories',lang)}>
   <button type="button" role="tab" aria-selected={view==='categories'} className={'button'+(view==='categories'?' active':'')} onClick={()=>setView('categories')}>{at('categories',lang)}</button>
   <button type="button" role="tab" aria-selected={view==='subcategories'} className={'button'+(view==='subcategories'?' active':'')} onClick={()=>setView('subcategories')}>{at('subcategories',lang)}</button>
  </div>
  {view==='categories'?<>
   <p className="hint-line">{at('category_off_note',lang)}</p>
   <div className="panel category-admin-list">{list.map((c,i)=><article className={'category-admin-row'+(c.enabled?'':' off')} key={c.key}>
    <div className="category-admin-order"><button className="icon-button" disabled={busy||i===0} onClick={()=>move(i,-1)} aria-label={at('move_up',lang)}><ArrowUp size={16}/></button><button className="icon-button" disabled={busy||i===list.length-1} onClick={()=>move(i,1)} aria-label={at('move_down',lang)}><ArrowDown size={16}/></button></div>
    <div className="category-admin-thumb">{categoryCover(c)?<img src={categoryCover(c)} alt="" loading="lazy"/>:<LayoutGrid size={22}/>}</div>
    <div className="category-admin-copy"><h3>{c.labels[lang]?.trim()||t(c.key)}</h3><p><code>{c.key}</code> · {at('places_n',lang,{n:counts.get(c.key)||0})}</p></div>
    <label className="switch-label"><Switch checked={c.enabled} disabled={busy} onCheckedChange={enabled=>void mutate('saveCategory',{key:c.key,enabled,version:c.version,labels:c.labels,image:c.image},true)}/>{at(c.enabled?'enabled':'disabled',lang)}</label>
    <button className="button small" onClick={()=>setEditing(c)}><Pencil size={15}/>{t('edit')}</button>
   </article>)}</div>
   {editing&&<CategoryEditor category={editing} lang={lang} t={t} busy={busy} mutate={mutate} onClose={()=>setEditing(null)}/>}
  </>:<SubcategoriesAdmin state={state} lang={lang} t={t} mutate={mutate} busy={busy}/>}
 </>;
}
function CategoryEditor({category,lang,t,busy,mutate,onClose}:{category:CategoryConfig;lang:Lang;t:Translate;busy:boolean;mutate:Mutate;onClose:()=>void}){
 const [c,setC]=useState(category);
 async function save(e:React.FormEvent){
  e.preventDefault();
  const labels=Object.fromEntries(Object.entries(c.labels).map(([k,v])=>[k,(v||'').trim()]).filter(([,v])=>v));
  const r=await mutate('saveCategory',{key:c.key,enabled:c.enabled,version:c.version,labels,image:c.image});
  if(r)onClose();
 }
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="editor-dialog">
  <DialogHeader><DialogTitle>{at('edit_category',lang)} · {c.labels[lang]?.trim()||t(c.key)}</DialogTitle><DialogDescription>{at('names_hint',lang)}</DialogDescription></DialogHeader>
  <form onSubmit={save}><div className="editor-scroll">
   <label className="switch-label"><Switch checked={c.enabled} onCheckedChange={enabled=>setC({...c,enabled})}/>{at(c.enabled?'enabled':'disabled',lang)}</label>
   <section className="form-section"><h3>{at('names',lang)}</h3><LangTexts value={c.labels} onChange={labels=>setC({...c,labels})} lang={lang} max={60} rows={1} placeholder={l=>at('default_name',lang,{name:translate(c.key,l)})}/></section>
   <section className="form-section"><h3>{at('cover',lang)}</h3><CoverPicker value={c.image||''} onChange={image=>setC({...c,image})} lang={lang} t={t}/>{!c.image&&categoryImages[c.key]&&<p className="hint-line">{at('defaults',lang)}: <img className="inline-thumb" src={categoryImages[c.key]} alt=""/></p>}</section>
  </div>
  <div className="dialog-actions"><small className="muted">{c.version?at('updated',lang)+': '+shortDate(c.updatedAt,lang):at('defaults',lang)}</small><button type="button" className="button" onClick={onClose}>{at('cancel',lang)}</button><button className="button primary" disabled={busy}>{busy?<Loader2 size={16} className="spin"/>:<CheckCircle2 size={16}/>}{at('save',lang)}</button></div>
  </form>
 </DialogContent></Dialog>;
}
function SubcategoriesAdmin({state,lang,t,mutate,busy}:Base){
 const list=state.subcategoryConfig?.length?state.subcategoryConfig:subcategoryConfigs();
 const groups=(state.categoryConfig?.length?state.categoryConfig:categoryConfigs())
  .map(category=>({...category,items:list.filter(item=>item.category===category.key)}))
  .filter(group=>group.items.length);
 const [editing,setEditing]=useState<SubcategoryConfig|null>(null);
 const counts=useMemo(()=>{
  const out=new Map<string,number>();
  for(const item of list){
   const def=(baseSubcategories[item.category]||[]).find(x=>x.id===item.id);
   out.set(`${item.category}:${item.id}`,def?state.venues.filter(v=>v.category===item.category&&matchesSubcategory(v.subcategory,def,item.labels)).length:0);
  }
  return out;
 },[list,state.venues]);
 function move(category:string,items:SubcategoryConfig[],index:number,step:number){
  const target=index+step;if(target<0||target>=items.length)return;
  const keys=items.map(item=>item.id);[keys[index],keys[target]]=[keys[target],keys[index]];
  void mutate('subcategoryOrder',{category,keys},true);
 }
 return <>
  <p className="hint-line">{at('subcategory_off_note',lang)}</p>
  <div className="subcategory-admin-groups">{groups.map(group=><section className="panel subcategory-admin-group" key={group.key}>
   <header><div><h2>{group.labels[lang]?.trim()||t(group.key)}</h2><small><code>{group.key}</code> · {at('places_n',lang,{n:group.items.reduce((sum,item)=>sum+(counts.get(`${item.category}:${item.id}`)||0),0)})}</small></div></header>
   <div className="category-admin-list">{group.items.map((item,index)=>{
    const def=(baseSubcategories[item.category]||[]).find(x=>x.id===item.id);
    const icon=item.icon||subcategoryIconPath(item.id);
    const label=def?subcategoryLabel(def,lang,item.labels):item.labels[lang]||item.id;
    return <article className={'category-admin-row subcategory-admin-row'+(item.enabled?'':' off')} key={item.id}>
     <div className="category-admin-order"><button className="icon-button" disabled={busy||index===0} onClick={()=>move(group.key,group.items,index,-1)} aria-label={at('move_up',lang)}><ArrowUp size={16}/></button><button className="icon-button" disabled={busy||index===group.items.length-1} onClick={()=>move(group.key,group.items,index,1)} aria-label={at('move_down',lang)}><ArrowDown size={16}/></button></div>
     <div className="category-admin-thumb subcategory-admin-thumb">{icon?<img src={icon} alt="" loading="lazy"/>:<LayoutGrid size={22}/>}</div>
     <div className="category-admin-copy"><h3>{label}</h3><p><code>{item.id}</code> · {at('places_n',lang,{n:counts.get(`${item.category}:${item.id}`)||0})}</p></div>
     <label className="switch-label"><Switch checked={item.enabled} disabled={busy} onCheckedChange={enabled=>void mutate('saveSubcategory',{id:item.id,category:item.category,enabled,version:item.version,labels:item.labels,icon:item.icon},true)}/>{at(item.enabled?'enabled':'disabled',lang)}</label>
     <button className="button small" onClick={()=>setEditing(item)}><Pencil size={15}/>{t('edit')}</button>
    </article>;
   })}</div>
  </section>)}</div>
  {editing&&<SubcategoryEditor subcategory={editing} lang={lang} t={t} busy={busy} mutate={mutate} onClose={()=>setEditing(null)}/>}
 </>;
}
function SubcategoryEditor({subcategory,lang,t,busy,mutate,onClose}:{subcategory:SubcategoryConfig;lang:Lang;t:Translate;busy:boolean;mutate:Mutate;onClose:()=>void}){
 const [c,setC]=useState(subcategory);
 const def=(baseSubcategories[c.category]||[]).find(item=>item.id===c.id);
 async function save(e:React.FormEvent){
  e.preventDefault();
  const labels=Object.fromEntries(Object.entries(c.labels).map(([k,v])=>[k,(v||'').trim()]).filter(([,v])=>v));
  const r=await mutate('saveSubcategory',{id:c.id,category:c.category,enabled:c.enabled,version:c.version,labels,icon:c.icon});
  if(r)onClose();
 }
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="editor-dialog">
  <DialogHeader><DialogTitle>{at('edit_subcategory',lang)} · {def?subcategoryLabel(def,lang,c.labels):c.id}</DialogTitle><DialogDescription>{at('names_hint',lang)}</DialogDescription></DialogHeader>
  <form onSubmit={save}><div className="editor-scroll">
   <label className="switch-label"><Switch checked={c.enabled} onCheckedChange={enabled=>setC({...c,enabled})}/>{at(c.enabled?'enabled':'disabled',lang)}</label>
   <section className="form-section"><h3>{at('names',lang)}</h3><LangTexts value={c.labels} onChange={labels=>setC({...c,labels})} lang={lang} max={60} rows={1} placeholder={l=>({name:def?subcategoryLabel(def,l):c.id})&&{name:def?subcategoryLabel(def,l):c.id}.name}/></section>
   <section className="form-section"><h3>{at('subcategory_icon',lang)}</h3><CoverPicker value={c.icon||''} onChange={icon=>setC({...c,icon})} lang={lang} t={t}/>{!c.icon&&def&&<p className="hint-line">{at('defaults',lang)}: <img className="inline-thumb" src={subcategoryIconPath(c.id)} alt=""/></p>}</section>
  </div>
  <div className="dialog-actions"><small className="muted">{c.version?at('updated',lang)+': '+shortDate(c.updatedAt,lang):at('defaults',lang)}</small><button type="button" className="button" onClick={onClose}>{at('cancel',lang)}</button><button className="button primary" disabled={busy}>{busy?<Loader2 size={16} className="spin"/>:<CheckCircle2 size={16}/>}{at('save',lang)}</button></div>
  </form>
 </DialogContent></Dialog>;
}

// ── Data quality ───────────────────────────────────────────────────────────────────────────────────────
export function sourceLabel(s:DataSource&{assumed?:boolean},lang:Lang){return at('source_'+s.kind,lang)+(s.name?' · '+s.name:'')}
export function DataQualityPage({state,lang,t,mutate,busy,city,edit}:Base&{city:string;edit:(v:Venue)=>void}){
 const [issue,setIssue]=useState<Issue|'all'>('all');const [category,setCategory]=useState('all');const [q,setQ]=useState('');const [limit,setLimit]=useState(60);
 const now=Date.now();
 const scoped=state.venues.filter(v=>v.status!=='archived'&&(city==='all'||v.city===city)&&(category==='all'||v.category===category));
 const rows=scoped.map(v=>({v,issues:issuesOf(v,now)}));
 // Real records first (most issues first); sample records last.
 const flagged=rows.filter(r=>r.issues.length).sort((a,b)=>Number(a.v.isDemo)-Number(b.v.isDemo)||b.issues.length-a.issues.length||a.v.name.localeCompare(b.v.name,'tr'));
 const complete=rows.length?Math.round((rows.length-flagged.length)/rows.length*100):100;
 const counts=Object.fromEntries(issueKinds.map(k=>[k,rows.filter(r=>r.issues.includes(k)).length])) as Record<Issue,number>;
 const visible=flagged.filter(r=>(issue==='all'||r.issues.includes(issue))&&searchText(r.v.name+' '+r.v.district).includes(searchText(q)));
 const today=istanbulDate();
 return <>
  <Title title={at('quality',lang)} text={at('quality_text',lang)}/>
  <div className="stats-grid">
   <div className="stat-card"><div className="stat-top"><span>{at('records',lang)}</span><ShieldCheck size={20}/></div><strong>{rows.length}</strong><small>{city==='all'?t('allCities'):city}</small></div>
   <div className="stat-card"><div className="stat-top"><span>{at('with_issues',lang)}</span><Pencil size={20}/></div><strong>{flagged.length}</strong><small>{at('all_issues',lang)}</small></div>
   <div className="stat-card"><div className="stat-top"><span>{at('complete_pct',lang)}</span><CheckCircle2 size={20}/></div><strong>{complete}%</strong><div className="quality-meter" aria-hidden="true"><span style={{width:complete+'%'}}/></div></div>
  </div>
  <div className="issue-chips" role="toolbar"><button className={issue==='all'?'active':''} onClick={()=>setIssue('all')}>{at('all_issues',lang)} <b>{flagged.length}</b></button>{issueKinds.filter(k=>counts[k]).map(k=><button key={k} className={(issue===k?'active ':'')+'issue-'+k} onClick={()=>setIssue(k)}>{at('issue_'+k,lang)} <b>{counts[k]}</b></button>)}</div>
  <div className="filters">
   <div className="search-input"><Search size={18}/><Input placeholder={t('search')} value={q} onChange={e=>setQ(e.target.value)} aria-label={t('search')}/></div>
   <select className="native-select" value={category} onChange={e=>setCategory(e.target.value)} aria-label={t('category')}><option value="all">{t('allCategories')}</option>{allCategories.map(c=><option key={c} value={c}>{t(c)}</option>)}</select>
  </div>
  {visible.length?<div className="panel table-panel"><table className="quality-table"><thead><tr><th>{t('name')}</th><th>{at('issues',lang)}</th><th>{at('source',lang)}</th><th>{at('checked',lang)}</th><th/></tr></thead><tbody>
   {visible.slice(0,limit).map(({v,issues})=>{const s=sourceOf(v);return <tr key={v.id}>
    <td><div className="quality-name">{placeholder(v.image)?<span className="quality-thumb empty"><ImagePlus size={16}/></span>:<img className="quality-thumb" src={v.image} alt="" loading="lazy"/>}<span><b>{v.name}</b><small>{t(v.category)} · {v.district?v.district+', ':''}{v.city}</small></span></div></td>
    <td><div className="issue-tags">{issues.map(k=><span key={k} className={'issue-tag issue-'+k}>{at('issue_'+k,lang)}</span>)}</div></td>
    <td><span className="source-cell">{sourceLabel(s,lang)}{s.assumed&&<small> ({at('assumed',lang)})</small>}{s.url&&<a href={s.url} target="_blank" rel="noreferrer" aria-label={at('source_url',lang)}><ExternalLink size={13}/></a>}</span></td>
    <td className={issues.includes('stale')?'stale':''}>{shortDate(checkedOn(v),lang)}</td>
    <td className="table-right"><div className="row-actions"><button className="button small" onClick={()=>edit(v)}><Pencil size={14}/>{at('fix',lang)}</button>{checkedOn(v)!==today&&<button className="text-button" disabled={busy} onClick={()=>void mutate('saveVenue',{...v,checkedAt:today})}>{at('mark_checked',lang)}</button>}</div></td>
   </tr>})}
  </tbody></table>{visible.length>limit&&<button className="button load-more" onClick={()=>setLimit(l=>l+60)}>{t('viewAll')} ({visible.length-limit})</button>}</div>
  :<div className="empty-state"><CheckCircle2 size={34}/><h2>{at('no_issues',lang)}</h2></div>}
 </>;
}

/** Overview card: how many provinces are live and how many records need attention. */
export function ContentControlPanel({state,lang,navigate}:{state:AppState;lang:Lang;navigate:(v:string)=>void}){
 const cities=state.cities?.length?state.cities:cityConfigs();
 const n=(s:CityStatus)=>cities.filter(c=>c.status===s).length;
 const flagged=state.venues.filter(v=>v.status!=='archived'&&issuesOf(v).length).length;
 const active=state.venues.filter(v=>v.status!=='archived').length;
 const pct=active?Math.round((active-flagged)/active*100):100;
 return <section className="panel content-control">
  <h2>{at('coverage',lang)}</h2>
  <p className="subtitle">{at('coverage_text',lang,{active:n('active'),soon:n('soon'),hidden:n('hidden')})}</p>
  <div className="coverage-bar" aria-hidden="true">{(['active','soon','hidden'] as const).map(s=><span key={s} className={s} style={{flexGrow:n(s)}}/>)}</div>
  <div className="content-control-quality"><div><b>{pct}%</b><span>{at('complete_pct',lang)}</span></div><small>{at('quality_score_text',lang,{n:flagged})}</small></div>
  <div className="admin-shortcuts">
   <button className="button" onClick={()=>navigate('cities')}><MapIcon size={18}/>{at('cities',lang)}<ChevronRight size={16}/></button>
   <button className="button" onClick={()=>navigate('categories')}><LayoutGrid size={18}/>{at('categories',lang)}<ChevronRight size={16}/></button>
   <button className="button" onClick={()=>navigate('quality')}><ShieldCheck size={18}/>{at('quality',lang)}<ChevronRight size={16}/></button>
  </div>
 </section>;
}

/** Source and last-check fields in the place editor. Admins edit them; partners see what saving means. */
export function SourceFields({value,onChange,lang,admin}:{value:Venue;onChange:(fn:(v:Venue)=>Venue)=>void;lang:Lang;admin:boolean}){
 const s=value.source||sourceOf(value);
 const set=(patch:Partial<DataSource>)=>onChange(v=>({...v,source:{kind:s.kind,name:s.name,url:s.url,...patch}}));
 if(!admin)return <p className="hint-line full">{at('partner_source_hint',lang)}</p>;
 return <section className="form-section full source-fields"><h3>{at('source_section',lang)}</h3><p className="subtitle">{at('source_section_hint',lang)}{!value.source&&' ('+at('assumed',lang)+')'}</p>
  <div className="form-grid">
   <Field label={at('source_kind',lang)}><select className="native-select" value={s.kind} onChange={e=>set({kind:e.target.value as DataSource['kind']})}>{sourceKinds.map(k=><option key={k} value={k}>{at('source_'+k,lang)}</option>)}</select></Field>
   <Field label={at('source_name',lang)}><Input maxLength={160} value={s.name} onChange={e=>set({name:e.target.value})}/></Field>
   <Field label={at('source_url',lang)} className="full"><Input type="url" maxLength={2048} placeholder="https://" value={s.url} onChange={e=>set({url:e.target.value.trim()})}/></Field>
   <Field label={at('checked_at',lang)}><div className="inline-field"><Input type="date" value={value.checkedAt||''} max={istanbulDate()} onChange={e=>onChange(v=>({...v,checkedAt:e.target.value}))}/><button type="button" className="button small" onClick={()=>onChange(v=>({...v,checkedAt:istanbulDate()}))}>{at('today',lang)}</button></div></Field>
  </div>
 </section>;
}
