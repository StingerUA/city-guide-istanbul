/**
 * Which Bosphorus Bridge picture the home header shows, decided by the real
 * sunrise and sunset in Istanbul (sun position formulas as used by SunCalc).
 */
export type BridgePhase='morning'|'noon'|'sunset'|'night';

const RAD=Math.PI/180,DAY=86400000,J1970=2440588,J2000=2451545;
// The bridge itself (Ortaköy – Beylerbeyi).
const BRIDGE={lat:41.0451,lng:29.0347};

export function sunTimes(date:Date,lat=BRIDGE.lat,lng=BRIDGE.lng){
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
/** Morning from 45 min before sunrise, golden hour from 90 min before sunset until 25 min after it. */
export function bridgePhase(date:Date):BridgePhase{
 const t=date.getTime();const{sunrise,sunset}=sunTimes(date);
 if(t>=sunrise-45*MIN&&t<sunrise+150*MIN)return'morning';
 if(t>=sunrise+150*MIN&&t<sunset-90*MIN)return'noon';
 if(t>=sunset-90*MIN&&t<sunset+25*MIN)return'sunset';
 return'night';
}
