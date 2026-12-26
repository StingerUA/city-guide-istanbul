'use client';
import {useEffect,useState} from 'react';
import {CheckCircle2,ExternalLink,Loader2} from 'lucide-react';
import {Input} from '@/components/ui/input';
import {at} from '@/lib/admin-i18n';
import type {Lang} from '@/lib/model';
import {TARIFF_SOURCE,TAXI_TYPES,type Rate,type TaxiTariff} from '@/lib/taxi';

/** Numbers are typed the Turkish way too: "71,94". */
const parse=(s:string)=>Number(s.trim().replace(/\s/g,'').replace(',','.'));
const show=(n:number)=>String(n).replace('.',',');
const RATE:(keyof Rate)[]=['open','km','hour','min'];
const TOLL=['bridge','yss','tunnel','tunnelNight'] as const;
type Draft={from:string;until:string;video:string;values:Record<string,string>};
const draftOf=(t:TaxiTariff):Draft=>({from:t.from,until:t.tolls.until,video:t.video,values:Object.fromEntries([...TAXI_TYPES.flatMap(k=>RATE.map(r=>[k+'.'+r,show(t.rates[k][r])])),...TOLL.map(k=>['toll.'+k,show(t.tolls[k])])])});

/** Admin: the taxi tariff behind the price estimate. */
export function TaxiAdminPage({lang,t,mutate,busy}:{lang:Lang;t:(k:string)=>string;mutate:(action:string,data:unknown,quiet?:boolean)=>Promise<Record<string,any>|undefined>;busy:boolean}){
 const [tariff,setTariff]=useState<TaxiTariff|null>(null),[draft,setDraft]=useState<Draft|null>(null),[failed,setFailed]=useState(false);
 async function load(){
  setFailed(false);
  try{const r=await fetch('/api/taxi',{cache:'no-store'});if(!r.ok)throw new Error();const d=await r.json() as TaxiTariff;setTariff(d);setDraft(draftOf(d))}catch{setFailed(true)}
 }
 useEffect(()=>{void load()},[]);
 if(!draft||!tariff)return <><h1>{at('taxi',lang)}</h1>{failed?<button className="button" onClick={()=>void load()}>{t('retry')}</button>:<p className="loading-line"><Loader2 size={15} className="spin"/>{t('loading')}</p>}</>;
 const value=(k:string)=>parse(draft.values[k]||''),valid=Object.keys(draft.values).every(k=>value(k)>=1&&value(k)<=100000);
 const field=(k:string,label:string)=><label className="field" key={k}><span>{label}</span><Input required inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" value={draft.values[k]} onChange={e=>setDraft({...draft,values:{...draft.values,[k]:e.target.value}})}/></label>;
 async function save(e:React.FormEvent){
  e.preventDefault();if(!valid||!draft||!tariff)return;
  const rates=Object.fromEntries(TAXI_TYPES.map(k=>[k,Object.fromEntries(RATE.map(r=>[r,value(k+'.'+r)]))]));
  if(await mutate('saveTaxi',{from:draft.from,rates,tolls:{...Object.fromEntries(TOLL.map(k=>[k,value('toll.'+k)])),until:draft.until},video:draft.video.trim(),version:tariff.version}))await load();
 }
 const expired=draft.until<new Date(Date.now()+3*3600000).toISOString().slice(0,10);
 return <>
  <div className="page-title"><div><p className="eyebrow">CITY GUIDE</p><h1>{at('taxi',lang)}</h1><p className="subtitle">{at('taxi_text',lang)}</p></div>
   <a className="button" href={TARIFF_SOURCE} target="_blank" rel="noreferrer">{at('taxi_official',lang)}<ExternalLink size={15}/></a></div>
  <form className="taxi-admin" onSubmit={save}>
   <section className="panel"><label className="field taxi-admin-date"><span>{at('taxi_from',lang)}</span><Input type="date" required value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value})}/></label>
    {TAXI_TYPES.map(k=><fieldset key={k}><legend><i className={'taxi-dot '+k} aria-hidden="true"/>{at('taxi_'+k,lang)}</legend><div>{RATE.map(r=>field(k+'.'+r,at('taxi_'+r,lang)))}</div></fieldset>)}</section>
   <section className="panel"><h2>{at('taxi_tolls',lang)}</h2>{expired&&<p className="taxi-admin-warn" role="status">{at('taxi_expired',lang)}</p>}
    <div className="taxi-admin-tolls">{field('toll.bridge',at('taxi_bridge',lang))}{field('toll.yss',at('taxi_yss',lang))}{field('toll.tunnel',at('taxi_tunnel',lang))}{field('toll.tunnelNight',at('taxi_tunnel_night',lang))}</div>
    <label className="field taxi-admin-date"><span>{at('taxi_until',lang)}</span><Input type="date" required value={draft.until} onChange={e=>setDraft({...draft,until:e.target.value})}/></label><p className="subtle-note">{at('taxi_until_note',lang)}</p></section>
   <section className="panel"><label className="field"><span>{at('taxi_video',lang)}</span><Input type="url" maxLength={200} placeholder="https://youtu.be/…" value={draft.video} onChange={e=>setDraft({...draft,video:e.target.value})}/></label><p className="subtle-note">{at('taxi_video_note',lang)}</p></section>
   <button className="button primary" disabled={busy||!valid}>{busy?<Loader2 size={16} className="spin"/>:<CheckCircle2 size={16}/>}{at('save',lang)}</button>
  </form>
 </>;
}
