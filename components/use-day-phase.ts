'use client';
import {useEffect,useState} from 'react';
import {dayPhase,type DayPhase} from '@/lib/sun-time';

/** Time of day in Istanbul, re-checked every minute and when the tab comes back into view. */
export function useDayPhase(){
 const[phase,setPhase]=useState<DayPhase|null>(null);
 useEffect(()=>{
  const tick=()=>setPhase(dayPhase(new Date()));tick();
  const id=window.setInterval(tick,60000);document.addEventListener('visibilitychange',tick);
  return()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',tick)};
 },[]);
 return phase;
}
