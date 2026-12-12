'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {flushSync} from 'react-dom';

export type TransitionDirection='forward'|'back'|'fade'|'theme';

function reducedMotion(){
 return typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Runs a screen change inside a View Transition (Chrome/Android WebView, Safari 18+), so the old and new
 * screens animate as one continuous motion. Falls back to an instant update elsewhere.
 */
export function runViewTransition(update:()=>void,direction:TransitionDirection='fade'){
 const doc=typeof document!=='undefined'?document as Document&{startViewTransition?:(cb:()=>void)=>{finished:Promise<void>}}:null;
 if(!doc?.startViewTransition||reducedMotion()){update();return}
 const root=doc.documentElement;
 root.dataset.vt=direction;
 try{
  const transition=doc.startViewTransition(()=>{flushSync(update)});
  transition.finished.catch(()=>{}).finally(()=>{if(root.dataset.vt===direction)delete root.dataset.vt});
 }catch{
  delete root.dataset.vt;update();
 }
}

/**
 * Sliding active pill for a shadcn/Radix TabsList. Render it as the first child of the list.
 * It follows the active trigger with a spring and keeps the active tab scrolled into view.
 */
export function TabIndicator(){
 const ref=useRef<HTMLSpanElement>(null);
 useLayoutEffect(()=>{
  const indicator=ref.current,list=indicator?.parentElement;
  if(!indicator||!list)return;
  let first=true,frame=0;
  const place=()=>{
   const active=list.querySelector<HTMLElement>('[data-slot=tabs-trigger][data-state=active]');
   if(!active)return;
   indicator.style.width=active.offsetWidth+'px';
   indicator.style.height=active.offsetHeight+'px';
   indicator.style.transform=`translate(${active.offsetLeft}px,${active.offsetTop}px)`;
   if(first){first=false;list.classList.add('has-tab-indicator');frame=requestAnimationFrame(()=>indicator.classList.add('ready'));return}
   if(list.scrollWidth>list.clientWidth)active.scrollIntoView({block:'nearest',inline:'nearest',behavior:reducedMotion()?'auto':'smooth'});
  };
  place();
  const mutations=new MutationObserver(place);
  mutations.observe(list,{subtree:true,attributes:true,attributeFilter:['data-state']});
  const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(place):null;
  resize?.observe(list);
  document.fonts?.ready.then(place).catch(()=>{});
  return ()=>{mutations.disconnect();resize?.disconnect();cancelAnimationFrame(frame);list.classList.remove('has-tab-indicator')};
 },[]);
 return <span ref={ref} className="tab-indicator" aria-hidden="true"/>;
}

/** True while the user scrolls down the page; the floating navigation shrinks then and grows back on scroll up. */
export function useCompactOnScroll(threshold=96){
 const [compact,setCompact]=useState(false);
 useEffect(()=>{
  let last=window.scrollY,ticking=false;
  const onScroll=()=>{
   if(ticking)return;ticking=true;
   requestAnimationFrame(()=>{
    const y=window.scrollY,delta=y-last;
    if(y<threshold)setCompact(false);
    else if(delta>6)setCompact(true);
    else if(delta<-6)setCompact(false);
    last=y;ticking=false;
   });
  };
  window.addEventListener('scroll',onScroll,{passive:true});
  return ()=>window.removeEventListener('scroll',onScroll);
 },[threshold]);
 return compact;
}
