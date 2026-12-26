/**
 * Turns the MET Norway forecast (Locationforecast 2.0 "complete", CC BY 4.0) into what City Guide shows:
 * the weather now, the next two days by the hour and seven days with their parts. Pure functions: the server
 * builds the forecast (app/api/weather/route.ts), the weather page and the advice on the home page read it.
 */
export type WeatherHour={/** Start of the hour, UTC milliseconds. */t:number;temp:number;feels:number;symbol:string;
 /** Millimetres in this hour. */rain:number;/** Chance of rain or snow, per cent; null when the source gives none. */chance:number|null;
 /** Metres per second. */wind:number;/** Where the wind comes from, degrees. */from:number;
 humidity:number;dew:number;uv:number;cloud:number;/** hPa at sea level. */pressure:number;fog:number};
export type DayPart={symbol:string;temp:number;rain:number}|null;
export type WeatherDay={/** YYYY-MM-DD in Türkiye. */date:string;min:number;max:number;symbol:string;rain:number;chance:number|null;wind:number;from:number;humidity:number;uv:number;
 /** Night 00–06, morning 06–12, afternoon 12–18, evening 18–24. */parts:[DayPart,DayPart,DayPart,DayPart]};
export type Forecast={temperature:number;symbol:string;time:string;updated:string;expires:number;source:string;now:WeatherHour;hours:WeatherHour[];days:WeatherDay[]};

type Details=Record<string,number|undefined>;
type Span={summary?:{symbol_code?:string};details?:Details};
type Step={time:string;data:{instant:{details:Details};next_1_hours?:Span;next_6_hours?:Span;next_12_hours?:Span}};
const HOUR=3600000,TURKEY=3*HOUR;// Türkiye keeps UTC+3 all year
/** Date and hour in Türkiye. */
export const local=(t:number)=>{const d=new Date(t+TURKEY);return {date:d.toISOString().slice(0,10),hour:d.getUTCHours(),day:d.getUTCDay()}};
const num=(v:unknown,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
const round=(v:number,digits=1)=>Math.round(v*10**digits)/10**digits;

/** Apparent temperature (Steadman, as used by the Australian weather service): humidity warms, wind cools. */
export function feelsLike(temp:number,humidity:number,wind:number){
 const vapour=humidity/100*6.105*Math.exp(17.27*temp/(237.7+temp));
 return temp+.33*vapour-.7*wind-4;
}
function hourOf(step:Step):WeatherHour|null{
 const d=step.data.instant.details,t=Date.parse(step.time);
 if(!Number.isFinite(t)||typeof d.air_temperature!=='number')return null;
 const one=step.data.next_1_hours,six=step.data.next_6_hours,temp=d.air_temperature,humidity=num(d.relative_humidity),wind=num(d.wind_speed);
 const chance=one?.details?.probability_of_precipitation??six?.details?.probability_of_precipitation;
 return {t,temp:round(temp),feels:round(feelsLike(temp,humidity,wind)),symbol:one?.summary?.symbol_code||six?.summary?.symbol_code||'',
  rain:round(one?num(one.details?.precipitation_amount):num(six?.details?.precipitation_amount)/6,2),chance:typeof chance==='number'?Math.round(chance):null,
  wind:round(wind),from:Math.round(num(d.wind_from_direction)),humidity:Math.round(humidity),dew:round(num(d.dew_point_temperature)),
  uv:round(num(d.ultraviolet_index_clear_sky)),cloud:Math.round(num(d.cloud_area_fraction)),pressure:Math.round(num(d.air_pressure_at_sea_level)),fog:Math.round(num(d.fog_area_fraction))};
}
export function buildForecast(data:unknown,now:number,expires:number):Forecast|null{
 const properties=(data as {properties?:{meta?:{updated_at?:string};timeseries?:Step[]}}|null)?.properties,series=properties?.timeseries;
 if(!Array.isArray(series))return null;
 const steps=series.filter(s=>s?.data?.instant?.details&&Date.parse(s.time)>now-HOUR),first=steps[0]&&hourOf(steps[0]);
 if(!first)return null;
 const hours:WeatherHour[]=[];
 for(const s of steps){if(!s.data.next_1_hours||hours.length>=48)break;const h=hourOf(s);if(h)hours.push(h)}

 type Pile={temps:number[];rain:number;chance:number[];wind:number;from:number;humidity:number[];uv:number;symbol:string;rank:number;parts:{temps:number[];rain:number;symbol:string;rank:number}[]};
 const piles=new Map<string,Pile>();
 const pile=(date:string)=>{let p=piles.get(date);if(!p)piles.set(date,p={temps:[],rain:0,chance:[],wind:0,from:0,humidity:[],uv:0,symbol:'',rank:0,parts:[0,1,2,3].map(()=>({temps:[],rain:0,symbol:'',rank:0}))});return p};
 steps.forEach((s,i)=>{
  const h=hourOf(s);if(!h)return;
  const at=local(h.t),p=pile(at.date),part=p.parts[Math.floor(at.hour/6)],six=s.data.next_6_hours,one=s.data.next_1_hours,next=steps[i+1]?Date.parse(steps[i+1].time)-h.t:6*HOUR;
  p.temps.push(h.temp);part.temps.push(h.temp);p.humidity.push(h.humidity);
  if(h.wind>p.wind){p.wind=h.wind;p.from=h.from}
  p.uv=Math.max(p.uv,h.uv);
  // Rain by the hour while the source has it, then in blocks of six hours shared between the days they touch.
  const add=(from:number,length:number,amount:number,chance:unknown)=>{
   for(let k=0;k<length;k++){const l=local(from+k*HOUR),q=pile(l.date);q.rain+=amount/length;q.parts[Math.floor(l.hour/6)].rain+=amount/length}
   if(typeof chance==='number')pile(local(from+length*HOUR/2).date).chance.push(chance);
  };
  if(one&&next<=HOUR)add(h.t,1,num(one.details?.precipitation_amount),one.details?.probability_of_precipitation);
  else if(six){
   add(h.t,Math.max(1,Math.min(6,Math.round(next/HOUR))),num(six.details?.precipitation_amount)*Math.min(1,next/(6*HOUR)),six.details?.probability_of_precipitation);
   const q=pile(local(h.t+3*HOUR).date);
   for(const v of [six.details?.air_temperature_max,six.details?.air_temperature_min])if(typeof v==='number')q.temps.push(v);
  }
  // The picture of the day: the twelve hours from nine in the morning, otherwise the hours nearest to midday.
  const long=s.data.next_12_hours?.summary?.symbol_code,block=six?.summary?.symbol_code||h.symbol,mid=local(h.t+3*HOUR);
  const rank=long&&at.hour===9?100:60-Math.abs(at.hour+3-15);
  const symbol=long&&at.hour===9?long:block;
  if(symbol&&rank>p.rank){p.rank=rank;p.symbol=symbol}
  if(block){
   const slot=pile(mid.date).parts[Math.floor(mid.hour/6)],fit=10-Math.abs(mid.hour%6-3);
   if(fit>slot.rank){slot.rank=fit;slot.symbol=block}
  }
 });
 const today=local(now).date,mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length;
 const days=[...piles].filter(([date,p])=>date>=today&&p.temps.length).sort(([a],[b])=>a<b?-1:1).slice(0,7).map(([date,p]):WeatherDay=>({
  date,min:round(Math.min(...p.temps)),max:round(Math.max(...p.temps)),symbol:p.symbol,rain:round(p.rain),chance:p.chance.length?Math.round(Math.max(...p.chance)):null,
  wind:p.wind,from:p.from,humidity:p.humidity.length?Math.round(mean(p.humidity)):0,uv:p.uv,
  parts:p.parts.map(q=>q.temps.length&&q.symbol?{symbol:q.symbol,temp:round(mean(q.temps)),rain:round(q.rain)}:null) as WeatherDay['parts']}));
 return {temperature:first.temp,symbol:first.symbol,time:new Date(first.t).toISOString(),updated:properties?.meta?.updated_at||'',expires,source:'MET Norway',now:first,hours,days};
}

/** Rain or snow that matters to somebody outside. */
export const wet=(h:Pick<WeatherHour,'rain'|'chance'>)=>h.rain>=.2||h.rain>=.1&&(h.chance??0)>=50;
/** When it starts to rain (or stops, if it rains now) within the next `within` hours; null when nothing changes. */
export function rainTurn(f:Pick<Forecast,'hours'>,now:number,within=24):{now:boolean;at:number|null}{
 const next=f.hours.filter(h=>h.t>now-HOUR&&h.t<now+within*HOUR),raining=!!next[0]&&wet(next[0]);
 const turn=next.findIndex((h,i)=>i>0&&(raining?!wet(h)&&!(next[i+1]&&wet(next[i+1])):wet(h)));
 return {now:raining,at:turn>0?next[turn].t:null};
}
