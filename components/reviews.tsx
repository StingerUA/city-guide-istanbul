'use client';
import React,{createContext,useContext,useMemo,useState} from 'react';
import {BadgeCheck,Camera,ChevronLeft,ChevronRight,Loader2,Pencil,Star,Trash2,X} from 'lucide-react';
import {toast} from 'sonner';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Textarea} from '@/components/ui/textarea';
import type {Lang,Review,Venue} from '@/lib/model';
import {decimal,intlTag} from '@/lib/now-i18n';
import {REVIEW_PHOTOS,REVIEW_TEXT,rating,rw,visibleReviews} from '@/lib/reviews';

type Mutate=(action:string,data:unknown,quiet?:boolean)=>Promise<Record<string,unknown>|undefined>;
type Shared={reviews:Review[];me:string;lang:Lang;t:(k:string)=>string;busy:boolean;mutate:Mutate;/** Opens the form, or asks a visitor to sign in. */write:(v:Venue)=>void;/** Reviews are written on the travellers' site only. */canWrite:boolean};
const Context=createContext<Shared|null>(null);
export const ReviewsProvider=Context.Provider;

export function Stars({value,size=16,label}:{value:number;size?:number;label?:string}){
 return <span className="rv-stars" role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true} style={{'--full':Math.min(100,value/5*100)+'%'} as React.CSSProperties}>
  {[0,1].map(k=><i key={k}>{[1,2,3,4,5].map(n=><Star key={n} size={size} fill="currentColor" strokeWidth={0}/>)}</i>)}</span>;
}
/** Guide places can be rated once they are in the database; a visitor is asked to sign in first. */
const open=(c:Shared,v:Venue)=>c.canWrite&&(!c.me||(v.worship?!!v.worship.stored:v.place?!!v.place.stored:true)&&v.ownerId!==c.me);
/** "★ 4,6 (12)" in lists; nothing while a place has no reviews. */
export function RatingBadge({id}:{id:string}){
 const c=useContext(Context),r=useMemo(()=>rating(c?visibleReviews(c.reviews,id):[]),[c?.reviews,id]);
 if(!c||!r.count)return null;
 return <span className="rv-badge"><Star size={13} fill="currentColor" strokeWidth={0} aria-hidden="true"/><b>{decimal(r.average,c.lang,1)}</b><small>({r.count})</small></span>;
}
/** Under the name of a place: its rating and the button that opens the form. */
export function ReviewLine({v}:{v:Venue}){
 const c=useContext(Context);if(!c)return null;
 const r=rating(visibleReviews(c.reviews,v.id)),mine=!!c.me&&c.reviews.some(x=>x.venueId===v.id&&x.userId===c.me);
 if(!r.count&&!open(c,v))return null;
 return <div className="rv-line">{r.count>0?<><Stars value={r.average} size={18} label={rw('out_of',c.lang,{n:decimal(r.average,c.lang,1)})}/><b>{decimal(r.average,c.lang,1)}</b><small>({r.count})</small></>:<Stars value={0} size={18}/>}
  {open(c,v)&&<button type="button" onClick={()=>c.write(v)}>{rw(mine?'mine':'write',c.lang)}</button>}</div>;
}
/** The "Reviews" tab of every kind of place. */
export function ReviewsPanel({v}:{v:Venue}){
 const c=useContext(Context),[sure,setSure]=useState(false),[shown,setShown]=useState(8);
 if(!c)return null;
 const {lang,t}=c,all=visibleReviews(c.reviews,v.id),mine=c.me?c.reviews.find(r=>r.venueId===v.id&&r.userId===c.me):undefined;
 const others=all.filter(r=>r!==mine).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),r=rating(all),can=open(c,v);
 return <div className="rv">
  {r.count>0&&<div className="rv-sum"><div><b>{decimal(r.average,lang,1)}</b><Stars value={r.average} size={17} label={rw('out_of',lang,{n:decimal(r.average,lang,1)})}/><small>{t('reviews')}: {r.count}</small></div>
   <ul aria-hidden="true">{[5,4,3,2,1].map(n=><li key={n}><span>{n}</span><i><i style={{width:r.stars[n-1]/r.count*100+'%'}}/></i></li>)}</ul></div>}
  {!r.count&&!mine&&<p className="rv-empty">{can?rw('first',lang):t('noReviews')}</p>}
  {can&&!mine&&<button type="button" className="button primary rv-write" onClick={()=>c.write(v)}><Star size={17} aria-hidden="true"/>{rw('write',lang)}</button>}
  {mine&&<section className="rv-mine"><h3>{rw('mine',lang)}</h3><ReviewItem r={mine} lang={lang} t={t}/>{mine.status==='hidden'&&<p className="rv-hidden">{rw('hidden',lang)}</p>}
   {can&&mine.status!=='hidden'&&<div className="rv-actions">{sure?<><span>{rw('remove_sure',lang)}</span><button type="button" className="button small danger" disabled={c.busy} onClick={async()=>{await c.mutate('deleteReview',{id:mine.id});setSure(false)}}>{rw('remove',lang)}</button><button type="button" className="button small" onClick={()=>setSure(false)}>{t('close')}</button></>
    :<><button type="button" className="button small" onClick={()=>c.write(v)}><Pencil size={14} aria-hidden="true"/>{rw('edit',lang)}</button><button type="button" className="button small" onClick={()=>setSure(true)}><Trash2 size={14} aria-hidden="true"/>{rw('remove',lang)}</button></>}</div>}</section>}
  {others.slice(0,shown).map(x=><ReviewItem key={x.id} r={x} lang={lang} t={t}/>)}
  {others.length>shown&&<button type="button" className="button" onClick={()=>setShown(n=>n+20)}>{t('viewAll')}</button>}
 </div>;
}
export function ReviewItem({r,lang,t}:{r:Review;lang:Lang;t:(k:string)=>string}){
 return <article className="rv-item"><header><span className="avatar" aria-hidden="true">{[...r.author][0]}</span><div><b>{r.author}</b><small>{new Date(r.editedAt||r.createdAt).toLocaleDateString(intlTag(lang),{day:'numeric',month:'long',year:'numeric'})}{r.isDemo?' · '+t('test'):''}</small></div></header>
  <div className="rv-given"><Stars value={r.rating} size={15} label={rw('out_of',lang,{n:r.rating})}/>{r.visited&&<span><BadgeCheck size={14} aria-hidden="true"/>{rw('visited',lang)}</span>}</div>
  {r.text&&<p>{r.text}</p>}
  {!!r.photos?.length&&<Photos urls={r.photos} lang={lang} t={t}/>}
  {r.reply&&<div className="review-reply"><b>{t('businessReply')}</b><p>{r.reply}</p></div>}</article>;
}
function Photos({urls,lang,t}:{urls:string[];lang:Lang;t:(k:string)=>string}){
 const [at,setAt]=useState(-1),step=(n:number)=>setAt(i=>(i+n+urls.length)%urls.length);
 return <><div className="rv-photos">{urls.map((u,i)=><button type="button" key={u} onClick={()=>setAt(i)} aria-label={rw('photo',lang,{n:i+1})}><img src={u} alt="" loading="lazy" decoding="async"/></button>)}</div>
  <Dialog open={at>=0} onOpenChange={o=>!o&&setAt(-1)}><DialogContent className="rv-viewer" onKeyDown={e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}}><DialogTitle className="sr-only">{rw('photo',lang,{n:at+1})}</DialogTitle><DialogDescription className="sr-only">{t('reviews')}</DialogDescription>
   {at>=0&&<img src={urls[at]} alt={rw('photo',lang,{n:at+1})}/>}
   {urls.length>1&&<div><button type="button" onClick={()=>step(-1)} aria-label={'← '+rw('photo',lang,{n:(at-1+urls.length)%urls.length+1})}><ChevronLeft/></button><span>{at+1} / {urls.length}</span><button type="button" onClick={()=>step(1)} aria-label={'→ '+rw('photo',lang,{n:(at+1)%urls.length+1})}><ChevronRight/></button></div>}</DialogContent></Dialog></>;
}

/** Smaller and without the hidden data of the camera (place, time, phone model). */
async function shrink(file:File):Promise<Blob>{
 const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'}),k=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
 canvas.width=Math.round(bitmap.width*k);canvas.height=Math.round(bitmap.height*k);
 canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 return new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(new Error('invalid_image')),'image/jpeg',.86));
}
export function ReviewForm({v,old,lang,t,mutate,busy,onClose}:{v:Venue;old?:Review;lang:Lang;t:(k:string)=>string;mutate:Mutate;busy:boolean;onClose:()=>void}){
 const [stars,setStars]=useState(old?.rating||0),[text,setText]=useState(old?.text||''),[photos,setPhotos]=useState<string[]>(old?.photos||[]),[loading,setLoading]=useState(0);
 async function add(e:React.ChangeEvent<HTMLInputElement>){
  const files=[...(e.currentTarget.files||[])].slice(0,REVIEW_PHOTOS-photos.length);e.currentTarget.value='';
  setLoading(files.length);
  for(const f of files){
   try{
    const form=new FormData();form.append('file',new File([await shrink(f)],'photo.jpg',{type:'image/jpeg'}));
    const r=await fetch('/api/upload',{method:'POST',body:form}),d=await r.json() as {url?:string;error?:string};
    if(!r.ok||!d.url)throw new Error(d.error);
    const url=d.url;setPhotos(p=>[...p,url]);
   }catch(x){const code=x instanceof Error?x.message:'',word=t(code);toast.error(code==='rate_limited'||code==='photo_limit'?word:rw('photo_failed',lang))}
   setLoading(n=>n-1);
  }
 }
 async function send(e:React.FormEvent){e.preventDefault();if(stars&&!loading&&await mutate('review',{venueId:v.id,rating:stars,text,photos},true)){toast.success(rw('published',lang));onClose()}}
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="rv-dialog"><DialogHeader><DialogTitle>{rw(old?'mine':'write',lang)}</DialogTitle><DialogDescription>{v.name}</DialogDescription></DialogHeader>
  <form className="rv-form" onSubmit={send}>
   <fieldset><legend>{rw('stars',lang)}</legend><div>{[1,2,3,4,5].map(n=><label key={n} className={n<=stars?'on':''}><input type="radio" name="stars" value={n} checked={stars===n} onChange={()=>setStars(n)} aria-label={rw('out_of',lang,{n})}/><Star size={36} fill="currentColor" strokeWidth={0} aria-hidden="true"/></label>)}</div></fieldset>
   <Textarea rows={4} maxLength={REVIEW_TEXT} value={text} onChange={e=>setText(e.target.value)} placeholder={rw('text',lang)} aria-label={rw('text',lang)}/>
   <div className="rv-pick">{photos.map((u,i)=><span key={u}><img src={u} alt={rw('photo',lang,{n:i+1})}/><button type="button" onClick={()=>setPhotos(p=>p.filter(x=>x!==u))} aria-label={rw('remove_photo',lang)+' '+(i+1)}><X size={15}/></button></span>)}
    {loading>0&&<span className="wait"><Loader2 size={22} className="spin"/></span>}
    {photos.length+loading<REVIEW_PHOTOS&&<label><Camera size={22} aria-hidden="true"/><small>{rw('add_photo',lang)}</small><input type="file" accept="image/*" multiple disabled={loading>0} onChange={e=>void add(e)}/></label>}</div>
   <p className="rv-note">{rw('optional',lang)}</p>
   <button className="button primary" disabled={busy||!stars||loading>0}>{busy&&<Loader2 size={16} className="spin"/>}{rw('publish',lang)}</button>
  </form></DialogContent></Dialog>;
}
