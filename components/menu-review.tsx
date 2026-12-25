'use client';
import {useMemo,useState} from 'react';
import {Check,Loader2,RotateCcw,X} from 'lucide-react';
import {currency,isRtl,languageOptions,searchText,type Lang,type Venue} from '@/lib/model';
import {menuGroups,menuText,rowsReady,type MenuCurrency,type MenuRow} from '@/lib/menu-draft';
import {parsePrice} from '@/lib/partner-agent';

export type MenuCardState={venueId:string;rows:MenuRow[];currency:MenuCurrency|'';replace:boolean;untranslated:number;
 status:'open'|'translating'|'saving'|'applied'|'discarded'|'undone';before:Venue|null;savedId?:string;live:boolean};
type Props={card:MenuCardState;venue:Venue|null;lang:Lang;t:(key:string)=>string;w:(key:string,vars?:Record<string,string|number>)=>string;busy:boolean;
 onChange:(change:Partial<MenuCardState>)=>void;onApply:()=>void;onDiscard:()=>void;onUndo:()=>void;onTranslate:()=>void};

/** The menu read from a photo: the owner checks names in a guest's language, corrects prices, drops lines and only then applies. */
export function MenuReview({card,venue,lang,t,w,busy,onChange,onApply,onDiscard,onUndo,onTranslate}:Props){
 const [shown,setShown]=useState<Lang>(lang==='tr'?'en':lang);
 const active=card.status==='open'||card.status==='saving'||card.status==='translating';
 const money=(card.currency||venue?.currency||'TRY') as MenuCurrency;
 const kept=card.rows.filter(r=>r.keep),noPrice=kept.filter(r=>r.price===null).length;
 // Dishes in the card today that the photos do not show; the owner decides whether they go.
 const old=useMemo(()=>{const names=new Set(card.rows.filter(r=>r.keep).map(r=>searchText(r.name.tr||'')));return (venue?.services||[]).filter(s=>!names.has(searchText(s.name.tr||''))).length},[card.rows,venue]);
 const patch=(key:string,change:Partial<MenuRow>)=>onChange({rows:card.rows.map(r=>r.key===key?{...r,...change}:r)});
 if(!active)return <div className={'lale-card '+card.status}><h3>{w('menu_count',{n:kept.length})}</h3>
  <div className="lale-done"><span>{card.status==='applied'&&<Check size={15}/>}{w('st_'+card.status)}</span>{card.status==='applied'&&card.before&&<button type="button" className="text-button" disabled={busy} onClick={onUndo}><RotateCcw size={14}/>{w('undo')}</button>}</div></div>;
 return <div className="lale-card menu-review">
  <h3>{w('menu_count',{n:kept.length})}</h3>
  <div className="menu-langs" role="group" aria-label={t('language')}>{languageOptions.map(o=><button type="button" key={o.value} aria-pressed={shown===o.value} aria-label={o.label} onClick={()=>setShown(o.value)}>{o.value.toUpperCase()}</button>)}</div>
  <div className="menu-rows">{menuGroups(card.rows).map((g,i)=><section key={g.key||i}>
   {g.key&&<h4 dir={isRtl(shown)?'rtl':'ltr'}>{menuText(g.title,shown)}</h4>}
   <ul>{g.items.map(r=>{const name=menuText(r.name,shown),original=r.name.tr||'';return <li key={r.key} className={r.keep?'':'off'}>
    <span className="menu-name"><b lang={shown} dir={isRtl(shown)&&!!r.name[shown]?'rtl':'ltr'}>{name}</b>{original!==name&&<small lang="tr" dir="ltr">{original}</small>}</span>
    {r.keep?<><PriceInput value={r.price} money={money} label={t('price')+' · '+original} disabled={card.status!=='open'} onChange={price=>patch(r.key,{price})}/>
     <button type="button" className="menu-drop" disabled={card.status!=='open'} aria-label={t('remove')+' · '+original} title={t('remove')} onClick={()=>patch(r.key,{keep:false})}><X size={16}/></button></>
     :<button type="button" className="text-button" onClick={()=>patch(r.key,{keep:true})}>{w('menu_putback')}</button>}
   </li>})}</ul>
  </section>)}</div>
  {noPrice>0&&<p className="lale-note">{w('menu_no_price',{n:noPrice})}</p>}
  {card.currency&&venue&&card.currency!==venue.currency&&<p className="lale-note">{w('menu_currency',{a:card.currency,b:venue.currency})}</p>}
  {card.untranslated>0&&card.status!=='translating'&&<div className="lale-note"><p>{w('menu_untranslated',{n:card.untranslated})}</p><button type="button" className="text-button" onClick={onTranslate}>{w('menu_translate_again')}</button></div>}
  {old>0&&<label className="menu-replace"><input type="checkbox" checked={card.replace} onChange={e=>onChange({replace:e.target.checked})}/><span>{w('menu_replace',{n:old})}</span></label>}
  <p className="menu-hint">{w('menu_note')}</p>
  {card.live&&<p className="lale-note">{w('live_note')} {venue?.services.length?w('menu_live_qr'):''}</p>}
  <div className="lale-actions">
   <button type="button" className="button" disabled={card.status==='saving'} onClick={onDiscard}>{w('discard')}</button>
   <button type="button" className="button primary" disabled={busy||card.status!=='open'||!rowsReady(card.rows)} onClick={onApply}>{card.status==='open'?<Check size={16}/>:<Loader2 size={16} className="spin"/>}{w('apply')}</button>
  </div>
 </div>;
}
function PriceInput({value,money,label,disabled,onChange}:{value:number|null;money:MenuCurrency;label:string;disabled:boolean;onChange:(v:number|null)=>void}){
 const [text,setText]=useState(value===null?'':String(value).replace('.',','));
 // "₺" for the owner's own currency; the number itself stays plain so it is easy to correct.
 const sign=currency(0,money,'tr').replace(/[\d.,\s]/g,'');
 return <label className={'menu-price'+(value===null?' missing':'')}><span aria-hidden="true">{sign}</span><input inputMode="decimal" value={text} disabled={disabled} aria-label={label} aria-invalid={value===null}
  onChange={e=>{const raw=e.target.value.replace(/[^\d.,]/g,'').slice(0,12);setText(raw);const n=raw?parsePrice(raw):null;onChange(n&&n>0?n:null)}}/></label>;
}
