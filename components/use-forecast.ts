'use client';
import {useCallback,useEffect,useState} from 'react';
import type {Forecast} from '@/lib/weather-forecast';

export type ForecastState={forecast:Forecast|null;failed:boolean;retry:()=>void};
/** The forecast for the centre of the chosen city; loaded again when it has expired and the page comes back into view. */
export function useForecast(lat:number|undefined,lon:number|undefined,enabled:boolean):ForecastState{
 const [forecast,setForecast]=useState<Forecast|null>(null),[failed,setFailed]=useState(false),[turn,setTurn]=useState(0);
 const retry=useCallback(()=>setTurn(n=>n+1),[]);
 useEffect(()=>{setForecast(null)},[lat,lon]);
 useEffect(()=>{
  if(!enabled)return;
  setFailed(false);
  if(lat===undefined||lon===undefined){setFailed(true);return}
  const abort=new AbortController();
  fetch('/api/weather?lat='+lat+'&lon='+lon,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])}).then(async r=>{
   if(!r.ok)throw new Error('unavailable');
   const d=await r.json() as Forecast;
   if(!Number.isFinite(d.temperature)||typeof d.symbol!=='string'||!Array.isArray(d.hours)||!Array.isArray(d.days)||!d.now)throw new Error('unavailable');
   setForecast(d);
  }).catch(()=>{if(!abort.signal.aborted)setFailed(true)});
  return()=>abort.abort();
 },[lat,lon,enabled,turn]);
 useEffect(()=>{
  const check=()=>{if(document.visibilityState==='visible'&&forecast&&forecast.expires<Date.now())setTurn(n=>n+1)};
  const id=window.setInterval(check,300000);document.addEventListener('visibilitychange',check);
  return()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',check)};
 },[forecast]);
 return {forecast,failed,retry};
}
