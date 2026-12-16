'use client';
import {useMemo,useState} from 'react';
import {Check,ChevronLeft,MapPin,Trash2,Navigation,PlayCircle} from 'lucide-react';
import type {Lang} from '@/lib/model';
import {ot} from '@/lib/onboarding-i18n';
import {pt} from '@/lib/profile-i18n';
import {clearProfile,emptyProfile,saveProfile,type LocalProfile} from '@/lib/local-profile';

/**
 * After the intro, a visitor without an account sets up a profile like in the Shell app
 * video — but with no phone number, SMS code or password: name and a few optional details,
 * then interests, then location. Saved on this device only (lib/local-profile.ts); afterwards
 * the visitor lands on the home page (sample places). The same details are edited in the
 * account section (GuestProfileCard).
 */
const COUNTRIES='AE AF AL AM AR AT AU AZ BA BD BE BG BH BR BY CA CH CL CN CO CY CZ DE DK DZ EE EG ES FI FR GB GE GR HR HU ID IE IL IN IQ IR IS IT JO JP KG KR KW KZ LB LT LU LV LY MA MD ME MK MX MY NG NL NO NZ OM PE PH PK PL PS PT QA RO RS RU SA SE SG SI SK SY TH TJ TM TN TR UA US UZ VN YE ZA'.split(' ');
const nameOk=(s:string)=>{const n=s.trim().length;return n>=2&&n<=50};
const emailOk=(s:string)=>!s.trim()||/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
export const profileValid=(p:LocalProfile)=>nameOk(p.first)&&(!p.last.trim()||nameOk(p.last))&&emailOk(p.email);

function useCountries(lang:Lang){
 return useMemo(()=>{
  let names:Intl.DisplayNames|null=null;try{names=new Intl.DisplayNames([lang==='zh'?'zh-CN':lang],{type:'region'})}catch{}
  return COUNTRIES.map(code=>({code,name:names?.of(code)||code})).sort((a,b)=>a.name.localeCompare(b.name,lang));
 },[lang]);
}

/** Name, last name, birth date, gender, country, email, where you stay. */
export function ProfileFields({value,onChange,lang,showErrors=false}:{value:LocalProfile;onChange:(p:LocalProfile)=>void;lang:Lang;showErrors?:boolean}){
 const countries=useCountries(lang);
 const[touched,setTouched]=useState<Record<string,boolean>>({});
 const set=<K extends keyof LocalProfile>(k:K,v:LocalProfile[K])=>onChange({...value,[k]:v});
 const err=(k:string,ok:boolean)=>(showErrors||touched[k])&&!ok;
 const blur=(k:string)=>()=>setTouched(t=>({...t,[k]:true}));
 const today=new Date().toISOString().slice(0,10);
 return <div className="ps-fields">
  <label className={'ps-field'+(err('first',nameOk(value.first))?' invalid':'')}><span>{pt('first',lang)}<i>*</i></span>
   <input value={value.first} onChange={e=>set('first',e.target.value)} onBlur={blur('first')} autoComplete="given-name" maxLength={50} placeholder={pt('first',lang)} aria-invalid={err('first',nameOk(value.first))}/>
   {err('first',nameOk(value.first))&&<small role="alert">{pt('name_error',lang)}</small>}</label>
  <label className={'ps-field'+(err('last',!value.last.trim()||nameOk(value.last))?' invalid':'')}><span>{pt('last',lang)}</span>
   <input value={value.last} onChange={e=>set('last',e.target.value)} onBlur={blur('last')} autoComplete="family-name" maxLength={50} placeholder={pt('last',lang)}/>
   {err('last',!value.last.trim()||nameOk(value.last))&&<small role="alert">{pt('name_error',lang)}</small>}</label>
  <label className="ps-field"><span>{pt('birth',lang)}</span><input type="date" value={value.birth} max={today} min="1900-01-01" onChange={e=>set('birth',e.target.value)} autoComplete="bday"/></label>
  <label className="ps-field"><span>{pt('gender',lang)}</span>
   <select value={value.gender} onChange={e=>set('gender',e.target.value as LocalProfile['gender'])}><option value="">{pt('choose',lang)}</option><option value="female">{pt('female',lang)}</option><option value="male">{pt('male',lang)}</option><option value="none">{pt('none',lang)}</option></select></label>
  <label className="ps-field"><span>{pt('country',lang)}</span>
   <select value={value.country} onChange={e=>set('country',e.target.value)} autoComplete="country"><option value="">{pt('choose',lang)}</option>{countries.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
  <label className={'ps-field'+(err('email',emailOk(value.email))?' invalid':'')}><span>{pt('email',lang)}</span>
   <input type="email" inputMode="email" value={value.email} onChange={e=>set('email',e.target.value)} onBlur={blur('email')} autoComplete="email" placeholder={pt('email',lang)}/>
   {err('email',emailOk(value.email))&&<small role="alert">{pt('email_error',lang)}</small>}</label>
  <label className="ps-switch"><span>{pt('stay_toggle',lang)}</span><input type="checkbox" role="switch" checked={value.stayOn} onChange={e=>set('stayOn',e.target.checked)}/><i aria-hidden="true"/></label>
  {value.stayOn&&<label className="ps-field"><span className="sr-only">{pt('stay',lang)}</span><input value={value.stay} onChange={e=>set('stay',e.target.value)} autoComplete="street-address" maxLength={160} placeholder={pt('stay',lang)}/></label>}
 </div>;
}

/** Category chips to pick interests. */
export function InterestChips({value,onChange,options,label}:{value:string[];onChange:(v:string[])=>void;options:string[];label:(c:string)=>string}){
 return <div className="ps-chips" role="group">{options.map(c=>{const on=value.includes(c);
  return <button type="button" key={c} aria-pressed={on} className={on?'on':''} onClick={()=>onChange(on?value.filter(x=>x!==c):[...value,c])}>{on&&<Check size={15} aria-hidden="true"/>}{label(c)}</button>})}</div>;
}

type Step='form'|'welcome'|'location';
export function ProfileSetup({lang,initial,interestOptions,interestLabel,locate,onClose}:{lang:Lang;initial:LocalProfile|null;interestOptions:string[];interestLabel:(c:string)=>string;locate:()=>Promise<boolean>;onClose:()=>void}){
 const[step,setStep]=useState<Step>('form');
 const[p,setP]=useState<LocalProfile>(initial||emptyProfile());
 const[tried,setTried]=useState(false);const[asking,setAsking]=useState(false);
 const valid=profileValid(p);
 const order:Step[]=['form','welcome','location'];const index=order.indexOf(step);
 const save=(next:LocalProfile)=>{setP(next);saveProfile(next)};
 function submitForm(e:React.FormEvent){e.preventDefault();setTried(true);if(!valid)return;save(p);setStep('welcome')}
 async function allow(){setAsking(true);const ok=await locate();setAsking(false);save({...p,location:ok?'granted':'denied'});onClose()}
 const rtl=lang==='ar';
 return <div className="onb ps" role="presentation">
  <div className="onb-card ps-card" role="dialog" aria-modal="true" aria-label={pt('title',lang)} dir={rtl?'rtl':'ltr'}>
   <header className="onb-top ps-top">
    <button type="button" className="onb-back" onClick={()=>setStep(order[Math.max(0,index-1)])} aria-label={ot('back',lang)} style={{visibility:index?'visible':'hidden'}}><ChevronLeft size={22}/></button>
    <div className="ps-progress" aria-hidden="true">{order.map((s,i)=><i key={s} className={i<=index?'on':''}/>)}</div>
    <button type="button" className="onb-later" onClick={onClose}>{ot('later',lang)}</button>
   </header>
   {step==='form'&&<form className="ps-screen" onSubmit={submitForm} noValidate>
    <div className="ps-scroll">
     <h2>{pt('title',lang)}</h2><p className="ps-lead">{pt('sub',lang)}</p>
     <ProfileFields value={p} onChange={setP} lang={lang} showErrors={tried}/>
     <p className="ps-required">{pt('required',lang)}</p>
    </div>
    <div className="ps-actions"><button type="submit" className="onb-next" aria-disabled={!valid}>{ot('next',lang)}</button></div>
   </form>}
   {step==='welcome'&&<div className="ps-screen">
    <div className="ps-scroll">
     <h2>{pt('welcome',lang).replace('{name}',p.first.trim())}</h2>
     <div className="ps-hero"><img src="/images/bridge/bridge-morning-960.webp" alt=""/></div>
     <p className="ps-lead">{pt('welcome_text',lang)}</p>
     <InterestChips value={p.interests} onChange={v=>setP({...p,interests:v})} options={interestOptions} label={interestLabel}/>
    </div>
    <div className="ps-actions"><button type="button" className="onb-next" onClick={()=>{save(p);setStep('location')}}>{pt('continue',lang)}</button><button type="button" className="ps-secondary" onClick={()=>setStep('location')}>{pt('maybe_later',lang)}</button></div>
   </div>}
   {step==='location'&&<div className="ps-screen">
    <div className="ps-scroll ps-center">
     <div className="ps-map" aria-hidden="true"><svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="78" fill="#e7e5ec"/><path d="M8 104 152 52M30 20l96 124M2 70h156M100 4 70 156" stroke="#fff" strokeWidth="9" fill="none"/><path d="M40 40 124 120" stroke="#fff" strokeWidth="5" fill="none"/></svg><span className="ps-pin"><img src="/images/logo-pin.svg" alt=""/></span></div>
     <h2>{pt('loc_title',lang)}</h2><p className="ps-lead">{pt('loc_text',lang)}</p>
    </div>
    <div className="ps-actions"><button type="button" className="onb-next" onClick={()=>void allow()} disabled={asking}><Navigation size={18}/>{pt('allow',lang)}</button><button type="button" className="ps-secondary" onClick={onClose}>{ot('later',lang)}</button></div>
   </div>}
  </div>
 </div>;
}

/** Account section for visitors without an account: the same details, editable; interests; location; intro. */
export function GuestProfileCard({lang,profile,interestOptions,interestLabel,locate,located,onCreate,onReplay,saveLabel,notify}:{lang:Lang;profile:LocalProfile|null;interestOptions:string[];interestLabel:(c:string)=>string;locate:()=>Promise<boolean>;located:boolean;onCreate:()=>void;onReplay:()=>void;saveLabel:string;notify:(m:string)=>void}){
 const[tried,setTried]=useState(false);
 const[edit,setEdit]=useState<LocalProfile|null>(null);const value=edit||profile;
 if(!value)return <section className="panel guest-profile"><h2>{pt('profile',lang)}</h2><p>{pt('empty',lang)}</p><p className="subtle-note">{pt('device_note',lang)}</p>
  <div className="guest-actions"><button className="button primary" onClick={onCreate}>{pt('create',lang)}</button><button className="button" onClick={onReplay}><PlayCircle size={17}/>{pt('replay',lang)}</button></div></section>;
 const dirty=!!edit;
 function save(){setTried(true);if(!edit||!profileValid(edit))return;saveProfile(edit);setEdit(null);setTried(false);notify(pt('saved',lang))}
 const askLocation=async()=>{const ok=await locate();saveProfile({...value!,location:ok?'granted':'denied'});setEdit(null);if(!ok)notify(pt('loc_blocked',lang))};
 return <section className="panel guest-profile">
  <h2>{pt('profile',lang)}</h2>
  <ProfileFields value={value} onChange={v=>setEdit(v)} lang={lang} showErrors={tried}/>
  <h3>{pt('interests',lang)}</h3>
  <InterestChips value={value.interests} onChange={v=>setEdit({...value,interests:v})} options={interestOptions} label={interestLabel}/>
  <div className="guest-profile-row"><span><MapPin size={17}/><b>{pt('location',lang)}</b> · {located?pt('loc_on',lang):pt('loc_off',lang)}</span>{!located&&<button className="button small" onClick={()=>void askLocation()}>{pt('allow',lang)}</button>}</div>
  <p className="subtle-note">{pt('device_note',lang)}</p>
  <div className="guest-actions">
   <button className="button primary" onClick={save} disabled={!dirty}>{saveLabel}</button>
   <button className="button" onClick={onReplay}><PlayCircle size={17}/>{pt('replay',lang)}</button>
   <button className="button ghost danger" onClick={()=>{clearProfile();setEdit(null)}}><Trash2 size={16}/>{pt('delete',lang)}</button>
  </div>
 </section>;
}
