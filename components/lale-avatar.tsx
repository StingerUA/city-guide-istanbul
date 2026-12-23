'use client';
import {useId} from 'react';

export type LaleMood='idle'|'thinking'|'happy';

/**
 * Lale, the partner assistant: a robot whose head is the tulip of the City Guide logo.
 * The logo's crown carries the antenna light, its two inner drops became the eyes and the
 * lower tip is the point of the map pin. Petals follow the chosen theme colour (--cg-*).
 */
export function LaleAvatar({size=44,mood='idle',className=''}:{size?:number;mood?:LaleMood;className?:string}){
 const id='lale'+useId().replace(/[^a-zA-Z0-9]/g,'');
 const url=(name:string)=>`url(#${id}-${name})`;
 return <svg className={'lale-avatar '+mood+(className?' '+className:'')} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
  <defs>
   <linearGradient id={id+'-bg'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="lale-bg-a"/><stop offset="1" className="lale-bg-b"/></linearGradient>
   <linearGradient id={id+'-shell'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff"/><stop offset="1" className="lale-shell-b"/></linearGradient>
   <linearGradient id={id+'-petal'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="lale-petal-a"/><stop offset="1" className="lale-petal-b"/></linearGradient>
   <linearGradient id={id+'-visor'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3B2236"/><stop offset="1" stopColor="#1B0F1B"/></linearGradient>
  </defs>
  <circle cx="60" cy="60" r="60" fill={url('bg')}/>
  <g className="lale-body">
   <path d="M15 30C13 60 24 88 60 112C46 90 39 64 41 41C31 41 21 37 15 30Z" fill={url('petal')}/>
   <path d="M105 30C107 60 96 88 60 112C74 90 81 64 79 41C89 41 99 37 105 30Z" fill={url('petal')}/>
   <path d="M33 22L48 31L60 10L72 31L87 22C95 54 86 84 60 111C34 84 25 54 33 22Z" fill={url('shell')}/>
   <path className="lale-seam" d="M48 88C52 92 56 93.5 60 93.500S68 92 72 88" fill="none" strokeWidth="2.4" strokeLinecap="round"/>
   <path className="lale-light" d="M60 22L65.5 30.500L60 39L54.5 30.500Z"/>
   <path d="M35 51C42 45 51 43 60 43S78 45 85 51C86.5 63 82 74 74 78.500C66 82 54 82 46 78.500C38 74 33.5 63 35 51Z" fill={url('visor')}/>
   <path d="M41 51.500C45 49 49 47.8 53 47.3" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="2" strokeLinecap="round"/>
   {mood==='happy'?<g className="lale-eyes" fill="none" strokeWidth="4.6" strokeLinecap="round"><path d="M45 66C47 59 54 59 56 66"/><path d="M64 66C66 59 73 59 75 66"/></g>
    :<g className="lale-eyes"><path transform="translate(-1.6 0)" d="M52 51.500C55 57 57.2 60.5 57.2 65A6.7 6.9 0 0 1 43.8 65C43.8 60 48.5 57 52 51.500Z"/><path d="M68 51.500C71.5 57 76.2 60 76.2 65A6.7 6.9 0 0 1 62.8 65C62.8 60.5 65 57 68 51.500Z"/></g>}
  </g>
 </svg>;
}
