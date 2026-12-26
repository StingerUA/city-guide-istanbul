'use client';
import {useEffect,useState} from 'react';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {CURRENCIES,convert,isCurrency,readAmount,type Currency} from '@/lib/exchange';
import type {Lang} from '@/lib/model';
import {intlTag} from '@/lib/now-i18n';

const KEY='city-guide-currency';
/** The upper line is typed: any amount in any currency. Tapping a line below moves that currency up. */
export function Exchange({open,close,lang,t}:{open:boolean;close:()=>void;lang:Lang;t:(k:string)=>string}){
 const [text,setText]=useState('1000'),[from,setFrom]=useState<Currency>('TRY');
 const [data,setData]=useState<{rates:Record<string,number>;updated:string}|null>(null),[error,setError]=useState(false);
 useEffect(()=>{try{const saved=localStorage.getItem(KEY);if(isCurrency(saved))setFrom(saved)}catch{/* private mode */}},[]);
 useEffect(()=>{if(open&&!data){setError(false);fetch('/api/rates').then(async r=>{if(!r.ok)throw new Error();setData(await r.json())}).catch(()=>setError(true))}},[open]);
 const pick=(c:Currency)=>{setFrom(c);try{localStorage.setItem(KEY,c)}catch{/* private mode */}};
 const tag=intlTag(lang),names=new Intl.DisplayNames([tag],{type:'currency'}),amount=readAmount(text);
 const show=(v:number|null)=>v===null?'—':new Intl.NumberFormat(tag,{maximumFractionDigits:v>=1000?0:v>=1?2:4}).format(v);
 return <Dialog open={open} onOpenChange={v=>!v&&close()}><DialogContent><DialogHeader><DialogTitle>{t('exchange')}</DialogTitle><DialogDescription>{t('referenceRates')}</DialogDescription></DialogHeader>
  <div className="fx"><div className="fx-top"><input inputMode="decimal" value={text} onChange={e=>setText(e.target.value)} onFocus={e=>e.target.select()} aria-label={t('amount')} aria-invalid={amount===null&&text!==''} maxLength={18}/>
   <select value={from} onChange={e=>pick(e.target.value as Currency)} aria-label={t('currency')}>{CURRENCIES.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
  {data?<><div className="fx-list">{CURRENCIES.filter(c=>c!==from).map(c=><button type="button" key={c} onClick={()=>pick(c)}><b>{c}</b><span>{names.of(c)}</span><strong>{show(amount===null?null:convert(amount,from,c,data.rates))}</strong></button>)}</div>
   <p className="fx-note">{t('rateDate')}: {new Date(data.updated).toLocaleDateString(tag)} · <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates By Exchange Rate API</a></p></>:<p>{t(error?'rates_unavailable':'loading')}</p>}</div>
 </DialogContent></Dialog>;
}
