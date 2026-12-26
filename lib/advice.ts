import {distanceKm} from './local-profile';
import type {Venue} from './model';
import {sunTimes} from './sun-time';
import {local,rainTurn,type Forecast} from './weather-forecast';

/**
 * "Now": three ideas for this very hour on the home page. They depend on the time of day, the forecast, the
 * sunset and the distance; nothing here claims that a place is open (the catalogue has no opening hours yet),
 * so museums are offered only in the middle of the day and never on their usual closing days.
 */
export type AdviceReason='sunset_make_it'|'sunset'|'rain_now'|'rain_later'|'cold'|'heat'|'evening'|'near'|'today'|'indoors'|'on_the_way'|'tomorrow'|'tomorrow_rain';
export type Advice={venue:Venue;reason:AdviceReason;/** When the rain starts. */at?:number;/** Kilometres in a straight line from the visitor (or their hotel). */km?:number;/** Minutes on foot. */walk?:number};
export type AdviceInput={venues:Venue[];now:Date;forecast:Pick<Forecast,'hours'|'days'>|null;near:{lat:number;lng:number}|null;interests?:readonly string[];/** Raised by "Other ideas". */turn?:number};

/** Known viewpoints for the last hour of light. */
const SUNSET=['g-galata-kulesi','g-pierre-loti-tepesi','g-kiz-kulesi','g-moda-sahili','g-camlica-tepesi'];
/** Streets and squares that live after dark. */
const EVENING=['g-istiklal-caddesi','g-galataport','g-sultanahmet-meydani','g-kadikoy-carsisi','g-moda-sahili','g-nisantasi','g-bagdat-caddesi'];
/** A good first choice for somebody who has just arrived, in this order, when the position is unknown. */
const CLASSICS=['g-sultanahmet-meydani','g-topkapi-sarayi','g-yerebatan-sarnici','g-galata-kulesi','g-kapalicarsi','g-misir-carsisi','g-dolmabahce-sarayi','g-arkeoloji-muzeleri','g-gulhane-parki','g-istiklal-caddesi','g-turk-islam-eserleri','g-istanbul-modern','g-fener-balat','g-kiz-kulesi','g-rumeli-hisari','g-emirgan-korusu','g-pera-muzesi','g-rahmi-koc-muzesi','g-beylerbeyi-sarayi','g-yildiz-parki'];
/** Far from the centre or by ferry only: a day of its own, not an idea for the next hour. */
const DAY_TRIP=/plaji|koyu|g-buyukada|g-polonezkoy|belgrad|arboretum|cilingoz|hipodrom/;
const COVERED_BAZAARS=['g-kapalicarsi','g-misir-carsisi'];

const indoor=(v:Venue)=>v.category==='museum'||v.id==='g-yerebatan-sarnici'||COVERED_BAZAARS.includes(v.id)||['hamam','mall','outlet','sauna'].includes(v.subcategory)||v.category==='beauty';
/** Dry enough for a rainy hour: a meal counts too, a walk or a boat does not. */
const sheltered=(v:Venue)=>indoor(v)||v.category==='restaurant'||v.category==='nightlife';
const outdoor=(v:Venue)=>v.category==='nature'||v.category==='history'&&v.id!=='g-yerebatan-sarnici'||v.subcategory==='street'||v.id==='g-arasta-carsisi';
/** Museums and palaces: ticket desks, closing days. */
const museum=(v:Venue)=>v.category==='museum'||['g-topkapi-sarayi','g-dolmabahce-sarayi','g-beylerbeyi-sarayi','g-aya-irini','g-rumeli-hisari'].includes(v.id);
function shutToday(v:Venue,weekday:number){
 if(v.id==='g-kapalicarsi')return weekday===0;
 if(v.id==='g-topkapi-sarayi'||v.id==='g-aya-irini')return weekday===2;
 // Most museums and all national palaces close on Mondays; the big archaeological ones do not.
 return weekday===1&&museum(v)&&!['g-arkeoloji-muzeleri','g-turk-islam-eserleri','g-panorama-1453'].includes(v.id);
}
/** A sample place knows its own hours. */
function shutNow(v:Venue,hour:number){
 const [a,b]=[parseInt(v.open),parseInt(v.close)];
 return Number.isFinite(a)&&Number.isFinite(b)&&a!==b&&(a<b?hour<a||hour>=b:hour<a&&hour>=b);
}
const pictured=(v:Venue)=>!!v.image&&(v.isDemo||!/^\/images\/(categories|worship)\//.test(v.image));
const placed=(v:Venue)=>!!(v.lat||v.lng);
/** Streets are longer than the straight line; a walker makes about 4.8 km an hour. */
export const walkMinutes=(km:number)=>Math.max(1,Math.round(km*1.3/4.8*60));

export function advise({venues,now,forecast,near,interests=[],turn=0}:AdviceInput):Advice[]{
 const {hour,day}=local(now.getTime()),{sunset}=sunTimes(now),left=(sunset-now.getTime())/60000;
 const rain=forecast?rainTurn(forecast,now.getTime(),9):{now:false,at:null};
 const current=forecast?.hours.find(h=>h.t>now.getTime()-3600000),grey=(current?.cloud??0)>85;
 const night=hour>=22||hour<6,tomorrow=(day+(hour<6?0:1))%7,weekday=night?tomorrow:day;
 const every=venues.filter(v=>v.status==='published'&&pictured(v)&&!['emergency','clinic','pray'].includes(v.category)&&!DAY_TRIP.test(v.id)&&!shutToday(v,weekday));
 const awake=every.filter(v=>night||!v.isDemo||!shutNow(v,hour)),pool=awake.filter(v=>!rain.now||sheltered(v)).length<3?every:awake;
 const km=(v:Venue)=>near&&placed(v)?distanceKm(near,v):undefined;
 const fame=(v:Venue)=>{const i=CLASSICS.indexOf(v.id);return i<0?CLASSICS.length+3:i};
 // Near by first, then the well-known; an interest is worth about a kilometre.
 const rank=(v:Venue)=>{const d=km(v),liked=interests.includes(v.category)?1:0;return (d===undefined?fame(v)*.6+(near?6:0):d*1.6+Math.min(fame(v),12)*.12)-liked*1.6};
 const used=new Set<string>(),result:Advice[]=[];
 const order=(fit:(v:Venue)=>boolean)=>pool.filter(v=>!used.has(v.id)&&fit(v)).sort((a,b)=>rank(a)-rank(b)||(a.id<b.id?-1:1));
 function take(reason:AdviceReason,fit:(v:Venue)=>boolean,extra:Partial<Advice>={}){
  const list=order(fit);if(!list.length)return false;
  // "Other ideas" walks down the list; close alternatives come first.
  const v=list[turn%Math.min(list.length,5)],d=km(v);
  used.add(v.id);result.push({venue:v,reason,...(d===undefined?{}:{km:d,walk:walkMinutes(d)}),...extra});
  return true;
 }
 const open=(v:Venue)=>!museum(v)||hour>=9&&hour<16;
 if(night){
  const ahead=forecast?.days.find(d=>d.date===local(now.getTime()+(hour<6?0:86400000)).date),wetDay=!!ahead&&(ahead.rain>=2||(ahead.chance??0)>=60);
  take(wetDay?'tomorrow_rain':'tomorrow',wetDay?indoor:outdoor);
  take(wetDay?'tomorrow_rain':'tomorrow',indoor);
 }else if(rain.now){
  take('rain_now',v=>indoor(v)&&open(v));
  take('indoors',v=>indoor(v)&&open(v)&&v.category!==result[0]?.venue.category)||take('indoors',v=>indoor(v)&&open(v));
 }else{
  if(left>=20&&left<=150&&!grey){
   const reach=(v:Venue)=>{const d=km(v);return d!==undefined&&walkMinutes(d)<=Math.min(45,left-10)};
   take('sunset_make_it',v=>SUNSET.includes(v.id)&&reach(v))||take('sunset',v=>SUNSET.includes(v.id)&&((km(v)??0)<12));
  }
  if(!result.length&&left<20)take('evening',v=>EVENING.includes(v.id)||v.isDemo&&['restaurant','nightlife'].includes(v.category));
  if(!result.length){
   const temp=current?.feels;
   if(temp!==undefined&&temp>=34)take('heat',v=>indoor(v)&&open(v));
   else if(temp!==undefined&&temp<=1)take('cold',v=>indoor(v)&&open(v));
  }
  if(!result.length)take(near?'near':'today',v=>outdoor(v)&&open(v));
  if(rain.at)take('rain_later',v=>indoor(v)&&open(v),{at:rain.at});
  else take(near&&order(v=>indoor(v)&&open(v)).some(v=>(km(v)??99)<3)?'indoors':'today',v=>indoor(v)&&open(v));
 }
 // The third idea lies next to the first one, so both fit into one walk.
 const start=result[0]?.venue;
 if(start&&placed(start)){
  const close=pool.filter(v=>!used.has(v.id)&&placed(v)&&open(v)&&(!rain.now||sheltered(v))&&v.category!==start.category&&distanceKm(start,v)<=1.6).sort((a,b)=>distanceKm(start,a)-distanceKm(start,b)||fame(a)-fame(b));
  const v=close[turn%Math.max(1,Math.min(close.length,4))];
  if(v){const d=km(v);used.add(v.id);result.push({venue:v,reason:night?'tomorrow':'on_the_way',...(d===undefined?{}:{km:d,walk:walkMinutes(d)})})}
 }
 for(const fit of [(v:Venue)=>open(v)&&(!rain.now||sheltered(v)),(v:Venue)=>(!museum(v)||v.isDemo)&&(!rain.now||sheltered(v)),()=>true])while(result.length<3&&take(night?'tomorrow':near?'near':'today',fit));
 return result.slice(0,3);
}

export type Greeting={kind:'sunset'|'sunrise';minutes:number}|{kind:'morning'|'day'|'evening'|'night'};
/** The headline over the bridge: a countdown while it is worth hurrying, otherwise a greeting. */
export function headline(now:Date):Greeting{
 const {hour}=local(now.getTime()),{sunrise,sunset}=sunTimes(now),to=(t:number)=>Math.ceil((t-now.getTime())/60000);
 if(to(sunset)>0&&to(sunset)<=180)return {kind:'sunset',minutes:to(sunset)};
 if(to(sunrise)>0&&to(sunrise)<=90)return {kind:'sunrise',minutes:to(sunrise)};
 return {kind:hour>=5&&hour<11?'morning':hour>=11&&hour<18&&to(sunset)>0?'day':hour>=22||hour<5?'night':'evening'};
}
