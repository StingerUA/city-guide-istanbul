import type {DayPhase} from './sun-time';

/**
 * Sights of Istanbul behind the weather page. Each opening of the page shows the next one.
 *
 * A new sight needs five pictures (one per time of day) from the same camera, 21:9, and nothing else:
 *   1. python3 scripts/landmark-pictures.py <id> <folder with the pictures>
 *      cuts them to size and finds the sky (public/images/landmarks/<id>/);
 *   2. set `ready:true` below.
 */
export type Landmark={id:string;/** Pictures are in place. */ready:boolean;/** Trees in the lower left corner that sway in the wind. */trees:boolean;
 /** Which part of the picture a phone shows, left and right edge (0..1): the whole sight with a little air. */phone:readonly[number,number]};
export const LANDMARKS:readonly Landmark[]=[
 {id:'ayasofya',ready:true,trees:true,phone:[.42,1]},
 {id:'galata',ready:false,trees:false,phone:[.42,1]},
 {id:'kiz-kulesi',ready:false,trees:false,phone:[.42,1]},
 {id:'sultanahmet',ready:false,trees:false,phone:[.42,1]},
 {id:'dolmabahce',ready:false,trees:false,phone:[.42,1]},
];
const folder=(id:string)=>id==='ayasofya'?'/images/mosque/mosque-':`/images/landmarks/${id}/`;
export const landmarkPhoto=(id:string,phase:DayPhase|string,width:number)=>folder(id)+phase+'-'+width+'.webp';
export const landmarkSky=(id:string)=>folder(id)+'sky-mask.png';

export const readyLandmarks=(all:readonly Landmark[]=LANDMARKS)=>all.filter(l=>l.ready);
/** The sight after the one shown last time; the first one for a new visitor or after a sight was removed. */
export function nextLandmark(last:string|null,all:readonly Landmark[]=LANDMARKS):Landmark{
 const list=readyLandmarks(all);return list[(list.findIndex(l=>l.id===last)+1)%list.length];
}
const KEY='city-guide-landmark';
/** Picks the sight for this opening of the page and remembers it on this phone. */
export function takeLandmark():Landmark{
 let last:string|null=null;try{last=localStorage.getItem(KEY)}catch{/* private mode */}
 const l=nextLandmark(last);try{localStorage.setItem(KEY,l.id)}catch{/* private mode */}
 return l;
}
