'use client';
import {useEffect,useState} from 'react';
import {Building2,CheckCircle2,Clock,XCircle,LogOut,Send,ExternalLink,Phone,MapPin,Plus,Camera,Navigation,Circle} from 'lucide-react';
import {toast} from 'sonner';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {visibleCategories,type Lang,type PartnerRequest,type Profile,type Venue} from '@/lib/model';
import {pt} from '@/lib/partner-i18n';
import {la} from '@/lib/partner-agent-i18n';
import {LaleAvatar} from '@/components/lale-avatar';

type Translate=(key:string)=>string;
type Mutate=(action:string,data:unknown,quiet?:boolean)=>Promise<Record<string,any>|undefined>;

async function signOut(){
 await fetch('/api/auth/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'signout'})});
 location.assign('/signin?return_to=/partner');
}

/**
 * What a signed-in visitor sees on the partner site: an application form, then its status.
 * Approval by an admin turns the account into a partner and this page into the partner panel.
 */
export function PartnerApply({lang,t,user,request,busy,mutate,tools,categories=visibleCategories}:{lang:Lang;t:Translate;user:Profile;request:PartnerRequest|null|undefined;busy:boolean;mutate:Mutate;tools:React.ReactNode;categories?:readonly string[]}){
 const [form,setForm]=useState({businessName:'',category:'restaurant',district:'',phone:'',website:'',note:''});
 useEffect(()=>{if(request)setForm({businessName:request.businessName,category:request.category||'restaurant',district:request.district,phone:request.phone,website:request.website,note:request.note})},[request?.version]);
 const set=(key:keyof typeof form)=>(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>)=>setForm(f=>({...f,[key]:e.target.value}));
 async function submit(e:React.FormEvent){
  e.preventDefault();
  const r=await mutate('partnerRequest',{...form,website:form.website.trim(),...(request?{version:request.version}:{})});
  if(r)toast.success(pt('sent_ok',lang));
 }
 const status=request?.status;
 return <div className="partner-apply">
  <header className="partner-apply-top"><a className="partner-apply-brand" href="/tourist"><img src="/images/logo-pin.svg" alt=""/><span>City Guide</span></a><div className="partner-apply-tools">{tools}</div></header>
  <main className="partner-apply-main">
   <section className="partner-apply-intro">
    <span className="partner-apply-icon"><Building2 size={26} aria-hidden="true"/></span>
    <h1>{pt('apply_title',lang)}</h1>
    <p>{pt('apply_text',lang)}</p>
    <p className="partner-apply-who">{pt('signed_as',lang,{email:user.email})}</p>
   </section>
   {status&&status!=='approved'&&<section className={'partner-status '+status} role="status">
    {status==='pending'?<Clock size={22} aria-hidden="true"/>:<XCircle size={22} aria-hidden="true"/>}
    <div><h2>{pt(status==='pending'?'status_pending':'status_rejected',lang)}</h2><p>{pt(status==='pending'?'status_pending_text':'status_rejected_text',lang)}</p>
     {request?.decisionNote&&<p className="partner-status-note"><b>{pt('admin_note',lang)}:</b> {request.decisionNote}</p>}</div>
   </section>}
   <form className="panel partner-apply-form" onSubmit={submit}>
    <label className="field"><span>{pt('business_name',lang)}</span><Input required minLength={2} maxLength={120} value={form.businessName} onChange={set('businessName')} autoComplete="organization"/></label>
    <div className="partner-apply-row">
     <label className="field"><span>{pt('category',lang)}</span><select className="native-select" value={form.category} onChange={set('category')}>{[...new Set([...categories,form.category])].map(c=><option key={c} value={c}>{t(c)}</option>)}</select></label>
     <label className="field"><span>{pt('district',lang)}</span><Input required minLength={2} maxLength={80} value={form.district} onChange={set('district')} placeholder="Kadıköy"/></label>
    </div>
    <div className="partner-apply-row">
     <label className="field"><span>{pt('phone',lang)}</span><Input required type="tel" minLength={5} maxLength={40} pattern="[+0-9 ()\-]+" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="+90 5xx xxx xx xx"/></label>
     <label className="field"><span>{pt('website',lang)}</span><Input type="url" maxLength={200} pattern="https://.*" value={form.website} onChange={set('website')} placeholder="https://"/></label>
    </div>
    <label className="field"><span>{pt('note',lang)}</span><Textarea maxLength={1000} rows={4} value={form.note} onChange={set('note')}/></label>
    <button className="button primary partner-apply-submit" disabled={busy}><Send size={17} aria-hidden="true"/>{pt(request?'resubmit':'submit',lang)}</button>
   </form>
   <nav className="partner-apply-links"><a href="/tourist"><ExternalLink size={15} aria-hidden="true"/>{pt('tourist_site',lang)}</a><button type="button" onClick={()=>void signOut()}><LogOut size={15} aria-hidden="true"/>{pt('signout',lang)}</button></nav>
  </main>
 </div>;
}

/** Admin overview panel: pending partner applications with approve / reject, plus recent decisions. */
export function PartnerRequestsPanel({lang,t,requests,busy,mutate}:{lang:Lang;t:Translate;requests:PartnerRequest[];busy:boolean;mutate:Mutate}){
 const [notes,setNotes]=useState<Record<string,string>>({});
 const pending=requests.filter(r=>r.status==='pending');
 const recent=requests.filter(r=>r.status!=='pending').slice(0,5);
 async function decide(r:PartnerRequest,decision:'approve'|'reject'){
  const result=await mutate('partnerDecision',{userId:r.userId,decision,note:(notes[r.userId]||'').trim(),version:r.version});
  if(result)toast.success(pt(decision==='approve'?'approved':'rejected',lang)+' · '+r.businessName);
 }
 return <section className="panel partner-requests">
  <div className="section-title"><div><h2>{pt('requests_title',lang)}{pending.length>0&&<span className="count-pill">{pending.length}</span>}</h2><p className="subtitle">{pt('requests_text',lang)}</p></div></div>
  {pending.length?<div className="partner-request-list">{pending.map(r=><article className="partner-request" key={r.userId}>
   <div className="partner-request-head"><b>{r.businessName}</b><span className="badge pending">{t(r.category)}</span></div>
   <p className="partner-request-meta"><span><MapPin size={14} aria-hidden="true"/>{r.district}</span><a href={'tel:'+r.phone}><Phone size={14} aria-hidden="true"/>{r.phone}</a>{r.website&&<a href={r.website} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true"/>{r.website.replace(/^https:\/\//,'')}</a>}</p>
   <p className="partner-request-who">{r.name||''}{r.email?' · '+r.email:''} · {new Date(r.updatedAt).toLocaleDateString()}</p>
   {r.note&&<p className="partner-request-note">{r.note}</p>}
   <Input value={notes[r.userId]||''} maxLength={500} onChange={e=>setNotes(n=>({...n,[r.userId]:e.target.value}))} placeholder={pt('decision_note',lang)} aria-label={pt('decision_note',lang)}/>
   <div className="partner-request-actions"><button className="button" disabled={busy} onClick={()=>void decide(r,'reject')}><XCircle size={16} aria-hidden="true"/>{pt('reject',lang)}</button><button className="button primary" disabled={busy} onClick={()=>void decide(r,'approve')}><CheckCircle2 size={16} aria-hidden="true"/>{pt('approve',lang)}</button></div>
  </article>)}</div>:<p className="subtle-note">{pt('no_requests',lang)}</p>}
  {recent.length>0&&<><h3 className="partner-recent-title">{pt('recent_decisions',lang)}</h3><ul className="partner-recent">{recent.map(r=><li key={r.userId}><span>{r.businessName}</span><span className={'badge '+(r.status==='approved'?'published':'archived')}>{pt(r.status,lang)}</span></li>)}</ul></>}
 </section>;
}

const placeholderImage=(image:string)=>!image||image.startsWith('/images/categories/')||image.startsWith('/images/worship/');
/** Partner overview: a live checklist built from the partner's own businesses. */
export function PartnerChecklist({lang,venues,onAdd,onEdit,onAsk}:{lang:Lang;venues:Venue[];onAdd:()=>void;onEdit:(v:Venue)=>void;onAsk?:()=>void}){
 const first=venues[0];
 const has=(test:(v:Venue)=>boolean)=>venues.some(test);
 const steps:[string,boolean,typeof Plus][]= [
  ['check_add',venues.length>0,Plus],
  ['check_photo',has(v=>!placeholderImage(v.image)),Camera],
  ['check_hours',has(v=>!!v.open&&!!v.close),Clock],
  ['check_location',has(v=>!!(v.lat||v.lng)),Navigation],
  ['check_contact',has(v=>!!v.phone),Phone],
  ['check_publish',has(v=>v.status==='pending'||v.status==='published'),Send],
 ];
 const done=steps.filter(s=>s[1]).length;
 return <section className="panel partner-checklist">
  <h2>{pt('checklist_title',lang)}</h2>
  <p className="subtitle">{pt('checklist_text',lang)}</p>
  <div className="partner-progress" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}><i style={{width:Math.round(done/steps.length*100)+'%'}}/></div>
  <p className="partner-progress-label">{pt('checklist_done',lang,{n:done,total:steps.length})}</p>
  <ul>{steps.map(([key,ok,Icon])=><li key={key} className={ok?'done':''}>
   {ok?<CheckCircle2 size={18} aria-hidden="true"/>:<Circle size={18} aria-hidden="true"/>}
   <span>{pt(key,lang)}</span>
   {!ok&&<button type="button" className="partner-check-action" aria-label={pt(key,lang)} title={pt(key,lang)} onClick={()=>key==='check_add'||!first?onAdd():onEdit(first)}><Icon size={15} aria-hidden="true"/></button>}
  </li>)}</ul>
  {onAsk&&<button type="button" className="button lale-ask" onClick={onAsk}><LaleAvatar size={30}/>{la(first?'go_tips':'go_new',lang)}</button>}
 </section>;
}
