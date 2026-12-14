'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Bell,CalendarCheck,CalendarX,CalendarCheck2,MessageSquareReply,EyeOff,LifeBuoy,CircleCheck,BadgeCheck,BadgeX,Megaphone,Settings2,Send,Trash2,Loader2,X} from 'lucide-react';
import {Switch} from '@/components/ui/switch';
import type {AppNotification,AppState,Lang,NotifyPrefs} from '@/lib/model';
import {nt,notificationTitle,notificationBody,timeAgo} from '@/lib/notification-i18n';
import {LangTexts} from '@/components/admin-content';
import {at} from '@/lib/admin-i18n';

type Mutate=(action:string,data:unknown,quiet?:boolean)=>Promise<Record<string,unknown>|undefined>;
const defaults:NotifyPrefs={booking:true,support:true,review:true,news:true};
const prefKeys:(keyof NotifyPrefs)[]=['booking','support','review','news'];

export function unreadNotifications(state:AppState){
 const seen=Date.parse(state.user?.notificationsSeenAt||'')||0;
 return (state.notifications||[]).filter(n=>(Date.parse(n.createdAt)||0)>seen);
}
function NotificationIcon({n}:{n:AppNotification}){
 const map:Record<string,typeof Bell>={booking_confirmed:CalendarCheck,booking_cancelled:CalendarX,booking_completed:CalendarCheck2,
  review_reply:MessageSquareReply,review_hidden:EyeOff,support_reply:LifeBuoy,support_resolved:CircleCheck,
  partner_approved:BadgeCheck,partner_rejected:BadgeX,news:Megaphone};
 const Icon=map[n.event]||Bell;
 return <span className={'notify-icon notify-'+n.kind+(n.event.endsWith('cancelled')||n.event.endsWith('hidden')||n.event.endsWith('rejected')?' negative':'')}><Icon size={18} aria-hidden="true"/></span>;
}
function NotificationRow({n,lang,fresh,onOpen}:{n:AppNotification;lang:Lang;fresh:boolean;onOpen?:(n:AppNotification)=>void}){
 const body=notificationBody(n,lang);
 const content=<><NotificationIcon n={n}/><span className="notify-copy"><b>{notificationTitle(n,lang)}</b>{body&&<span>{body}</span>}<small>{timeAgo(n.createdAt,lang)}</small></span>{fresh&&<span className="notify-dot" aria-label={nt('new',lang)}/>}</>;
 return onOpen&&n.kind!=='news'?<button type="button" className={'notify-row'+(fresh?' fresh':'')} onClick={()=>onOpen(n)}>{content}</button>:<div className={'notify-row'+(fresh?' fresh':'')}>{content}</div>;
}

/** Bell in the traveller's header: unread badge, list of notifications; opening it marks them read. */
export function NotificationBell({state,lang,mutate,onOpen,onSettings}:{state:AppState;lang:Lang;mutate:Mutate;onOpen:(n:AppNotification)=>void;onSettings:()=>void}){
 const [open,setOpen]=useState(false);const [fresh,setFresh]=useState<Set<string>>(new Set());
 // The header is sticky with a backdrop blur, which would clip a positioned child, so the panel is
 // rendered at the end of <body> and placed under the bell.
 const [place,setPlace]=useState<{top:number;right:number}>({top:72,right:16});
 const panel=useRef<HTMLElement>(null);const button=useRef<HTMLButtonElement>(null);
 const items=state.notifications||[];const unread=unreadNotifications(state);
 useEffect(()=>{
  if(!open)return;
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);button.current?.focus()}};
  window.addEventListener('keydown',key);panel.current?.focus();
  return()=>window.removeEventListener('keydown',key);
 },[open]);
 function toggle(){
  if(open){setOpen(false);return}
  // Keep the "new" dots for what was unread when the panel opened, then mark everything read.
  const r=button.current?.getBoundingClientRect();
  if(r)setPlace({top:Math.round(r.bottom+10),right:Math.max(12,Math.round(window.innerWidth-r.right))});
  setFresh(new Set(unread.map(n=>n.id)));setOpen(true);
  if(unread.length)void mutate('notificationsSeen',{},true);
 }
 const label=unread.length?nt('notifications',lang)+' · '+nt('unread',lang,{n:unread.length}):nt('notifications',lang);
 return <div className="notify-wrap">
  <button ref={button} type="button" className={'notify-bell'+(unread.length?' has-unread':'')} aria-label={label} title={label} aria-expanded={open} aria-haspopup="dialog" onClick={toggle}>
   <Bell size={21} aria-hidden="true"/>{unread.length>0&&<span className="notify-badge" aria-hidden="true">{unread.length>9?'9+':unread.length}</span>}
  </button>
  {open&&createPortal(<><div className="notify-backdrop" onClick={()=>setOpen(false)}/>
   <section ref={panel} tabIndex={-1} className="notify-panel" role="dialog" aria-label={nt('notifications',lang)} style={{top:place.top,right:place.right}}>
    <header><h2>{nt('notifications',lang)}</h2><div>
     <button type="button" className="icon-button" onClick={()=>{setOpen(false);onSettings()}} aria-label={nt('settings',lang)} title={nt('settings',lang)}><Settings2 size={18}/></button>
     <button type="button" className="icon-button" onClick={()=>setOpen(false)} aria-label={nt('close',lang)} title={nt('close',lang)}><X size={18}/></button>
    </div></header>
    {items.length?<div className="notify-list">{items.map(n=><NotificationRow key={n.id} n={n} lang={lang} fresh={fresh.has(n.id)} onOpen={x=>{setOpen(false);onOpen(x)}}/>)}</div>
     :<div className="notify-empty"><span><Bell size={26} aria-hidden="true"/></span><b>{nt('empty',lang)}</b><p>{nt('empty_hint',lang)}</p></div>}
   </section></>,document.body)}
 </div>;
}

/** Account page: what to be notified about, and the latest notifications. */
export function NotificationSettings({state,lang,mutate,busy,onOpen}:{state:AppState;lang:Lang;mutate:Mutate;busy:boolean;onOpen:(n:AppNotification)=>void}){
 const prefs={...defaults,...(state.user?.notifyPrefs||{})};
 const items=state.notifications||[];const [all,setAll]=useState(false);
 const unread=new Set(unreadNotifications(state).map(n=>n.id));
 return <section className="panel notify-settings" id="notification-settings">
  <h2>{nt('notifications',lang)}</h2><p className="subtitle">{nt('settings_hint',lang)}</p>
  <div className="notify-prefs">{prefKeys.map(k=><label key={k} className="notify-pref"><span><b>{nt('pref_'+k,lang)}</b><small>{nt('pref_'+k+'_hint',lang)}</small></span>
   <Switch checked={prefs[k]} disabled={busy} onCheckedChange={v=>void mutate('notificationPrefs',{...prefs,[k]:v},true)} aria-label={nt('pref_'+k,lang)}/></label>)}</div>
  <h3>{nt('recent',lang)}</h3>
  {items.length?<div className="notify-list">{(all?items:items.slice(0,4)).map(n=><NotificationRow key={n.id} n={n} lang={lang} fresh={unread.has(n.id)} onOpen={onOpen}/>)}</div>
   :<p className="notify-empty-line">{nt('empty',lang)}</p>}
  {items.length>4&&!all&&<button type="button" className="text-button" onClick={()=>setAll(true)}>{nt('show_all',lang)} ({items.length})</button>}
 </section>;
}

/** Admin: send an announcement to every traveller, see what was sent, remove one. */
export function AnnouncementsPage({state,lang,mutate,busy}:{state:AppState;lang:Lang;mutate:Mutate;busy:boolean}){
 const [title,setTitle]=useState<Partial<Record<Lang,string>>>({});const [body,setBody]=useState<Partial<Record<Lang,string>>>({});
 const [confirm,setConfirm]=useState('');
 const ready=!!(title.tr?.trim()||title.en?.trim());
 async function send(e:React.FormEvent){
  e.preventDefault();if(!ready)return;
  const r=await mutate('announce',{title,body});
  if(r){setTitle({});setBody({})}
 }
 const list=state.announcements||[];
 return <>
  <div className="page-title"><div><p className="eyebrow">CITY GUIDE</p><h1>{at('announcements',lang)}</h1><p className="subtitle">{at('announcements_text',lang)}</p></div></div>
  <div className="announce-grid">
   <form className="panel announce-form" onSubmit={send}>
    <h2>{at('new_announcement',lang)}</h2>
    <section className="form-section"><h3>{at('announce_title',lang)}</h3><LangTexts value={title} onChange={setTitle} lang={lang} max={120} rows={1}/></section>
    <section className="form-section"><h3>{at('announce_body',lang)}</h3><LangTexts value={body} onChange={setBody} lang={lang} max={1000} rows={4}/></section>
    {!ready&&<p className="hint-line">{at('announce_need_title',lang)}</p>}
    <div className="announce-preview"><span className="notify-icon notify-news"><Megaphone size={18}/></span><span className="notify-copy"><b>{title[lang]||title.tr||title.en||at('announce_title',lang)}</b><span>{body[lang]||body.tr||body.en||''}</span></span></div>
    <div className="form-actions"><button className="button primary" disabled={busy||!ready}>{busy?<Loader2 size={16} className="spin"/>:<Send size={16}/>}{at('send',lang)}</button></div>
   </form>
   <section className="panel announce-list"><h2>{at('sent_list',lang)}</h2>
    {list.length?list.map(n=><article key={n.id} className="announce-item">
     <div><b>{notificationTitle(n,lang)}</b><p>{notificationBody(n,lang)}</p><small>{timeAgo(n.createdAt,lang)} · {Object.keys(n.title||{}).map(l=>l.toUpperCase()).join(' ')}</small></div>
     {confirm===n.id?<div className="row-actions"><button className="button small danger" disabled={busy} onClick={async()=>{await mutate('deleteAnnouncement',{id:n.id});setConfirm('')}}><Trash2 size={14}/>{at('confirm_delete',lang)}</button><button className="text-button" onClick={()=>setConfirm('')}>{at('cancel',lang)}</button></div>
      :<button className="icon-button" onClick={()=>setConfirm(n.id)} aria-label={at('delete',lang)} title={at('delete',lang)}><Trash2 size={16}/></button>}
    </article>):<p className="notify-empty-line">{at('no_announcements',lang)}</p>}
   </section>
  </div>
 </>;
}
