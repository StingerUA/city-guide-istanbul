'use client';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {Copy,Download,ExternalLink,Info,Loader2,Printer} from 'lucide-react';
import {toast} from 'sonner';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import type {Lang} from '@/lib/model';
import {qt} from '@/lib/qr-i18n';
import {downloadBlob,fileSlug,posterImage,type Poster} from '@/lib/qr-poster';

/** The printable QR poster of a table menu or a hotel reception, with download, print and copy. */
export function QrDialog({poster,lang,notes=[],onClose}:{poster:Poster;lang:Lang;notes?:string[];onClose:()=>void}){
 const [image,setImage]=useState<{url:string;blob:Blob}|null>(null);
 useEffect(()=>{
  let live=true,url='';
  posterImage(poster).then(blob=>{if(!live)return;url=URL.createObjectURL(blob);setImage({url,blob})}).catch(()=>{if(live)toast.error(poster.url)});
  return()=>{live=false;if(url)URL.revokeObjectURL(url)};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[poster.url,poster.name,poster.kind]);
 function print(){
  document.documentElement.dataset.print='qr';
  const done=()=>{delete document.documentElement.dataset.print;window.removeEventListener('afterprint',done)};
  window.addEventListener('afterprint',done);
  window.print();
 }
 async function copy(){try{await navigator.clipboard.writeText(poster.url);toast.success(qt('poster_copied',lang))}catch{window.prompt(qt('poster_copy',lang),poster.url)}}
 return <Dialog open onOpenChange={o=>!o&&onClose()}><DialogContent className="qr-dialog">
  <DialogHeader><DialogTitle>{qt('poster_'+poster.kind,lang)}</DialogTitle><DialogDescription>{qt('poster_'+poster.kind+'_text',lang)}</DialogDescription></DialogHeader>
  <div className="qr-poster">{image?<img src={image.url} alt={qt('poster_'+poster.kind,lang)+' · '+poster.name}/>:<Loader2 size={26} className="spin" role="status"/>}</div>
  {notes.map(n=><p key={n} className="qr-note"><Info size={16} aria-hidden="true"/><span>{n}</span></p>)}
  <div className="qr-actions">
   <button type="button" className="button primary" disabled={!image} onClick={()=>image&&downloadBlob(image.blob,'qr-'+fileSlug(poster.name)+'.png')}><Download size={17} aria-hidden="true"/>{qt('poster_download',lang)}</button>
   <button type="button" className="button" disabled={!image} onClick={print}><Printer size={17} aria-hidden="true"/>{qt('poster_print',lang)}</button>
   <button type="button" className="button" onClick={()=>void copy()}><Copy size={17} aria-hidden="true"/>{qt('poster_copy',lang)}</button>
   <a className="button" href={poster.url} target="_blank" rel="noreferrer"><ExternalLink size={17} aria-hidden="true"/>{qt('poster_open',lang)}</a>
  </div>
  <p className="qr-url" dir="ltr">{poster.url.replace('https://','')}</p>
  {image&&createPortal(<div className="qr-print" aria-hidden="true"><img src={image.url} alt=""/></div>,document.body)}
 </DialogContent></Dialog>;
}
