/**
 * Time of day in Istanbul from the real sunrise and sunset (sun position
 * formulas as used by SunCalc). The home header (Bosphorus Bridge) and the
 * weather card (Hagia Sophia) pick their pictures from it.
 */
export type DayPhase='dawn'|'morning'|'noon'|'evening'|'night';
export type BridgePhase='morning'|'noon'|'sunset'|'night';

const RAD=Math.PI/180,DAY=86400000,J1970=2440588,J2000=2451545;
// Historic peninsula / Bosphorus; the few minutes between the two spots do not matter here.
const ISTANBUL={lat:41.0451,lng:29.0347};

export function sunTimes(date:Date,lat=ISTANBUL.lat,lng=ISTANBUL.lng){
 const days=date.getTime()/DAY-0.5+J1970-J2000;
 const lw=RAD*-lng,phi=RAD*lat;
 const n=Math.round(days-0.0009-lw/(2*Math.PI));
 const ds=0.0009+lw/(2*Math.PI)+n;
 const M=RAD*(357.5291+0.98560028*ds);
 const C=RAD*(1.9148*Math.sin(M)+0.02*Math.sin(2*M)+0.0003*Math.sin(3*M));
 const L=M+C+RAD*102.9372+Math.PI;
 const dec=Math.asin(Math.sin(L)*Math.sin(RAD*23.4397));
 const transit=(x:number)=>J2000+x+0.0053*Math.sin(M)-0.0069*Math.sin(2*L);
 const noon=transit(ds);
 const w=Math.acos((Math.sin(RAD*-0.833)-Math.sin(phi)*Math.sin(dec))/(Math.cos(phi)*Math.cos(dec)));
 const set=transit(0.0009+(w+lw)/(2*Math.PI)+n);
 const rise=noon-(set-noon);
 const toMs=(j:number)=>(j+0.5-J1970)*DAY;
 return{sunrise:toMs(rise),sunset:toMs(set)};
}

const MIN=60000;
/**
 * dawn: 50 min before sunrise to 20 min after · morning: until 2½ h after sunrise ·
 * noon: until 90 min before sunset · evening: until 25 min after sunset · night: the rest.
 */
export function dayPhase(date:Date):DayPhase{
 const t=date.getTime();const{sunrise,sunset}=sunTimes(date);
 if(t>=sunrise-50*MIN&&t<sunrise+20*MIN)return'dawn';
 if(t>=sunrise+20*MIN&&t<sunrise+150*MIN)return'morning';
 if(t>=sunrise+150*MIN&&t<sunset-90*MIN)return'noon';
 if(t>=sunset-90*MIN&&t<sunset+25*MIN)return'evening';
 return'night';
}

/** The bridge has four pictures: dawn uses the morning one, evening the sunset one. */
export function bridgePhase(date:Date):BridgePhase{
 const p=dayPhase(date);return p==='dawn'?'morning':p==='evening'?'sunset':p;
}
