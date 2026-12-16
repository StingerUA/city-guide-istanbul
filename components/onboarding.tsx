'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight,CircleCheck,Sparkles,Star} from 'lucide-react';
import {languageOptions,type Lang} from '@/lib/model';
import {ot} from '@/lib/onboarding-i18n';
import {gt} from '@/lib/guest-i18n';

/**
 * First-run carousel (modelled on the video the owner sent): full-screen slides with a big
 * headline, a photo filling the bottom, dots and a Next button; "Later" (tr: Daha sonra,
 * ru: Пропустить) in the corner. Visitors without an account end on a sign-up screen.
 * Tourist slides invite to act; partner slides show features and where to tap.
 * Shown once per site and browser; `?intro` in the address opens it again.
 */
type Surface='tourist'|'partner';
type Slide={key:string;image:string;pos:string;chip?:ReactNode;how?:string[][]};
export const introSeenKey=(surface:Surface)=>'city-guide-intro-'+surface;

export function Onboarding({surface,guest,lang,setLang,theme,t,onClose}:{surface:Surface;guest:boolean;lang:Lang;setLang:(l:Lang)=>void;theme:string;t:(k:string)=>string;onClose:(reason?:'guest')=>void}){
 const tx=(k:string)=>ot(k,lang).replace('{campaigns}',t('campaigns'));
 const label=(k:string)=>t(k).replace(/,\s*%$/,'');
 const slides:Slide[]=surface==='tourist'?[
  {key:'t1',image:'/images/istanbul.webp',pos:'50% 55%'},
  {key:'t2',image:'/images/restaurant.webp',pos:'50% 60%',chip:<span className="onb-chip"><CircleCheck size={18}/>{t('confirmed')}</span>},
  {key:'t3',image:'/images/mosque/mosque-evening-1440.webp',pos:'74% 50%',chip:<span className="onb-chip"><Sparkles size={18}/>Ask Me!</span>},
 ]:[
  {key:'p1',image:'/images/categories/nightlife.webp',pos:'50% 50%',how:[[label('venues'),label('addVenue')]],
   chip:<span className="onb-chip onb-langs">{['TR','EN','RU','DE','AR','中文'].map(c=><i key={c}>{c}</i>)}<b>+6</b></span>},
  {key:'p2',image:'/images/restaurant.webp',pos:'50% 60%',how:[[label('bookings'),label('confirm')]],
   chip:<span className="onb-chip onb-booking"><span><b>2 · 20:00</b><small>{t('pending')}</small></span><em>{t('confirm')}</em></span>},
  {key:'p3',image:'/images/shopping.webp',pos:'50% 50%',how:[[label('venues'),label('edit'),label('discount')],[label('reviews'),label('reply')]],
   chip:<span className="onb-chip onb-offer"><b>−15%</b><span><Star size={15} fill="currentColor"/>4.8</span></span>},
 ];
 const final=guest;// visitors without an account end on the sign-up screen
 const count=slides.length+(final?1:0);
 const[index,setIndex]=useState(0);const[drag,setDrag]=useState(0);
 const start=useRef<{x:number;y:number}|null>(null);
 const root=useRef<HTMLDivElement>(null),nextButton=useRef<HTMLButtonElement>(null);
 const onFinal=final&&index===slides.length;
 const back=encodeURIComponent('/'+surface);
 const links={signup:`/signin?mode=signup&return_to=${back}&lang=${lang}`,signin:`/signin?return_to=${back}&lang=${lang}`};
 const markSeen=()=>{try{localStorage.setItem(introSeenKey(surface),'1')}catch{}};
 const close=()=>{markSeen();onClose()};
 const go=(i:number)=>setIndex(Math.max(0,Math.min(count-1,i)));
 const next=()=>index>=count-1?close():go(index+1);

 useEffect(()=>{nextButton.current?.focus({preventScroll:true,focusVisible:false} as FocusOptions);const body=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=body}},[]);
 // Keys work wherever the focus is while the carousel is open.
 const keys=useRef<(e:KeyboardEvent)=>void>(()=>{});
 keys.current=(e:KeyboardEvent)=>{
  const inSelect=e.target instanceof HTMLSelectElement;
  if(e.key==='Escape'){e.preventDefault();close()}
  else if(e.key==='ArrowRight'&&!inSelect)go(index+1);
  else if(e.key==='ArrowLeft'&&!inSelect)go(index-1);
  else if(e.key==='Tab'&&root.current){// keep focus inside the carousel
   const items=[...root.current.querySelectorAll<HTMLElement>('button,a[href],select')].filter(el=>!el.closest('[inert]')&&el.offsetParent!==null);
   if(!items.length)return;const first=items[0],last=items[items.length-1];
   if(!root.current.contains(document.activeElement)){e.preventDefault();first.focus();return}
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
 };
 useEffect(()=>{const handle=(e:KeyboardEvent)=>keys.current(e);document.addEventListener('keydown',handle);return()=>document.removeEventListener('keydown',handle)},[]);
 const down=(e:React.PointerEvent)=>{if(e.pointerType==='mouse'&&e.button!==0)return;start.current={x:e.clientX,y:e.clientY}};
 const move=(e:React.PointerEvent)=>{if(!start.current)return;const dx=e.clientX-start.current.x,dy=e.clientY-start.current.y;
  if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy))setDrag((index===0&&dx>0)||(index===count-1&&dx<0)?dx*0.3:dx)};
 const up=(e:React.PointerEvent)=>{if(!start.current)return;const dx=e.clientX-start.current.x;start.current=null;setDrag(0);if(dx<-50)go(index+1);else if(dx>50)go(index-1)};
 const rtl=lang==='ar';

 return <div className="onb" data-surface={surface}>
  <div ref={root} className={'onb-card'+(onFinal?' on-final':'')} role="dialog" aria-modal="true" aria-label="City Guide">
   <header className="onb-top">
    <button type="button" className="onb-back" onClick={()=>go(index-1)} aria-label={ot('back',lang)} style={{visibility:index?'visible':'hidden'}}><ChevronLeft size={22}/></button>
    <select className="onb-lang" value={lang} onChange={e=>setLang(e.target.value as Lang)} aria-label={t('language')}>
     {languageOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    {!onFinal&&<button type="button" className="onb-later" onClick={close}>{ot('later',lang)}</button>}
   </header>
   <div className="onb-viewport" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{start.current=null;setDrag(0)}}>
    <div className={'onb-track'+(drag?' dragging':'')} dir="ltr" style={{transform:`translate3d(calc(${-index*100}% + ${drag}px),0,0)`}}>
     {slides.map((s,i)=><section key={s.key} className={'onb-slide'+(i===index?' active':'')} role="group" aria-roledescription="slide" aria-label={`${i+1} / ${count}`} aria-hidden={i!==index} inert={i!==index} dir={rtl?'rtl':'ltr'}>
      <div className="onb-copy">
       <span className="onb-logo"><img src="/images/logo-pin.svg" alt="" width={512} height={512}/></span>
       <h2>{tx(s.key+'_title')}</h2>
       <p>{tx(s.key+'_text')}</p>
       {s.how&&<div className="onb-how"><small>{ot('how',lang)}</small>{s.how.map(path=><span key={path.join('>')}>{path.map((step,j)=><span key={j}>{j>0&&<i aria-hidden="true">›</i>}<b>{step}</b></span>)}</span>)}</div>}
      </div>
      <div className="onb-photo"><img src={s.image} alt="" style={{objectPosition:s.pos}} draggable={false}/>{s.chip&&<div className="onb-chip-wrap" aria-hidden="true">{s.chip}</div>}</div>
     </section>)}
     {final&&<section className={'onb-slide onb-final'+(onFinal?' active':'')} role="group" aria-roledescription="slide" aria-label={`${count} / ${count}`} aria-hidden={!onFinal} inert={!onFinal} dir={rtl?'rtl':'ltr'}>
      <img className="onb-final-photo" alt="" draggable={false}
       src={surface==='tourist'?`/images/bridge/bridge-night-${['pink','blue','green'].includes(theme)?theme:'pink'}-1600.webp`:'/images/mosque/mosque-night-1440.webp'}
       style={{objectPosition:surface==='tourist'?'88% 50%':'74% 50%'}}/>
      <div className="onb-final-body">
       <div className="onb-final-brand"><span className="onb-logo big"><img src="/images/logo-pin.svg" alt="" width={512} height={512}/></span><span className="onb-wordmark">City Guide</span></div>
       <h2>{ot(surface==='tourist'?'tf_title':'pf_title',lang)}</h2>
       <p>{ot(surface==='tourist'?'tf_text':'pf_text',lang)}</p>
       <div className="onb-final-actions">
        <a className="onb-primary" href={links.signup} onClick={markSeen}>{surface==='tourist'?ot('signup_free',lang):gt('guest_signup',lang)}</a>
        <div className="onb-divider"><span>{ot(surface==='tourist'?'member_tourist':'member_partner',lang)}</span></div>
        <a className="onb-secondary" href={links.signin} onClick={markSeen}>{gt('guest_signin',lang)}</a>
        <button type="button" className="onb-guest" onClick={()=>{markSeen();onClose('guest')}}>{ot(surface==='tourist'?'guest_tourist':'guest_partner',lang)}</button>
       </div>
      </div>
     </section>}
    </div>
   </div>
   {!onFinal&&<footer className="onb-bottom" dir="ltr">
    <div className="onb-dots" role="tablist" aria-label={`${index+1} / ${count}`}>{Array.from({length:count},(_,i)=><button key={i} type="button" role="tab" aria-selected={i===index} aria-label={`${i+1} / ${count}`} className={i===index?'active':''} onClick={()=>go(i)}/>)}</div>
    {/* A small, quiet arrow instead of a big button (owner's request); swiping works too. */}
    <button ref={nextButton} type="button" className="onb-arrow" onClick={next} aria-label={index===count-1?ot(surface==='tourist'?'start_tourist':'start_partner',lang):ot('next',lang)} title={index===count-1?ot(surface==='tourist'?'start_tourist':'start_partner',lang):ot('next',lang)}><ChevronRight size={20} aria-hidden="true"/></button>
   </footer>}
  </div>
 </div>;
}
