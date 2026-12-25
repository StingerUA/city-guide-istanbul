'use client';
import {Globe} from 'lucide-react';
import {languageOptions,type Lang} from '@/lib/model';
import {translate} from '@/lib/i18n';
/** Language choice of the stand-alone pages (hotel, table menu); the guide opens in the same language afterwards. */
export function LangSelect({lang,onChange}:{lang:Lang;onChange:(l:Lang)=>void}){
 return <label className="scan-lang"><Globe size={18} aria-hidden="true"/><span className="sr-only">{translate('language',lang)}</span>
  <select value={lang} onChange={e=>onChange(e.target.value as Lang)}>{languageOptions.map(o=><option key={o.value} value={o.value}>{o.label.split(' · ')[1]}</option>)}</select></label>;
}
