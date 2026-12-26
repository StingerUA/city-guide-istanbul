/**
 * Distances along İstanbul's roads without any outside service: the small road network built by
 * scripts/road-network.py (OpenStreetMap, ODbL) loads once, when the taxi page needs it, and the
 * fastest way is found on the phone itself. No address ever leaves the device.
 */
export type Point={lat:number;lng:number};
export type Crossing='bridge15'|'fsm'|'yss'|'avrasya';
const CROSSINGS:readonly(Crossing|null)[]=[null,'bridge15','fsm','yss','avrasya'];
export type Drive={/** Kilometres by road. */km:number;/** Minutes with free roads. */minutes:number;crossing:Crossing|null;/** Part of the way is a toll motorway. */tollRoad:boolean};

/** Usual speed of a taxi with free roads, km/h, by road class (see CLASSES in scripts/road-network.py). */
const SPEED=[66,52,35,31,27,22,17,11,42,35,26];
/** Junctions, lights and turns: seconds per piece of road that is not a motorway. */
const STOP=[0,1,5,5,5,4,4,4,2,2,4];
const BOTH=16,TOLL=32;

export class RoadNetwork{
 readonly nodes:number;
 private lat:Float64Array;private lng:Float64Array;
 /** Outgoing edges of node i: first[i] … first[i+1]. */
 private first:Uint32Array;private to:Uint32Array;private metres:Float32Array;private kind:Uint16Array;
 /** May a trip start or end here? Never in the middle of a motorway. */
 private street:Uint8Array;
 private grid=new Map<number,number[]>();
 constructor(raw:Uint8Array){
  if(raw.length<12||String.fromCharCode(...raw.subarray(0,4))!=='CGR1')throw new Error('Not a road network');
  const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),n=this.nodes=view.getUint32(4,true),stored=view.getUint32(8,true);
  let at=12;
  const varint=()=>{let v=0,shift=1;for(;;){const b=raw[at++];if(b===undefined)throw new Error('Road network is cut short');v+=(b&127)*shift;if(b<128)return v;shift*=128}};
  const signed=()=>{const v=varint();return v%2?-(v+1)/2:v/2};
  this.lat=new Float64Array(n);this.lng=new Float64Array(n);
  for(let i=0,a=0,b=0;i<n;i++){a+=signed();b+=signed();this.lat[i]=a/1e5;this.lng[i]=b/1e5}
  const from=new Uint32Array(stored),target=new Uint32Array(stored),length=new Uint32Array(stored),kinds=new Uint16Array(stored),degree=new Uint32Array(n+1);
  for(let i=0,e=0;i<n;i++)for(let k=varint();k>0;k--,e++){
   from[e]=i;target[e]=i+signed();length[e]=varint();kinds[e]=varint();
   degree[i]++;if(kinds[e]&BOTH)degree[target[e]]++;
  }
  this.first=new Uint32Array(n+1);for(let i=0;i<n;i++)this.first[i+1]=this.first[i]+degree[i];
  const total=this.first[n],next=this.first.slice(0,n);
  this.to=new Uint32Array(total);this.metres=new Float32Array(total);this.kind=new Uint16Array(total);this.street=new Uint8Array(n);
  for(let e=0;e<stored;e++){
   const put=(a:number,b:number)=>{const s=next[a]++;this.to[s]=b;this.metres[s]=length[e];this.kind[s]=kinds[e]};
   put(from[e],target[e]);if(kinds[e]&BOTH)put(target[e],from[e]);
   const c=kinds[e]&15;if(c>=2&&c<=7)this.street[from[e]]=this.street[target[e]]=1;
  }
  for(let i=0;i<n;i++)if(this.street[i]){const key=this.cell(this.lat[i],this.lng[i]);const list=this.grid.get(key);if(list)list.push(i);else this.grid.set(key,[i])}
 }
 private cell(lat:number,lng:number,dy=0,dx=0){return (Math.floor(lat*200)+dy)*100000+Math.floor(lng*150)+dx}
 private gap(i:number,p:Point){const x=(this.lng[i]-p.lng)*83900,y=(this.lat[i]-p.lat)*111200;return Math.hypot(x,y)}
 /** The street corners around a point, nearest first; empty far from any street (sea, forest, outside the city). */
 near(p:Point,count=6,limit=1500):{node:number;metres:number}[]{
  for(let ring=1;ring<=3;ring++){
   const found:{node:number;metres:number}[]=[];
   for(let y=-ring;y<=ring;y++)for(let x=-ring;x<=ring;x++)for(const node of this.grid.get(this.cell(p.lat,p.lng,y,x))||[])found.push({node,metres:this.gap(node,p)});
   const close=found.filter(f=>f.metres<=limit).sort((a,b)=>a.metres-b.metres).slice(0,count);
   if(close.length)return close;
  }
  return [];
 }
 /** The fastest way by car, or null when a point is not on this network. `avoid`: crossings not to use. */
 drive(a:Point,b:Point,avoid:readonly Crossing[]=[]):Drive|null{
  const starts=this.near(a),ends=this.near(b);
  if(!starts.length||!ends.length)return null;
  const n=this.nodes,time=new Float32Array(n).fill(Infinity),before=new Int32Array(n).fill(-1),edge=new Int32Array(n).fill(-1),done=new Uint8Array(n);
  const finish=new Map(ends.map(e=>[e.node,e.metres]));
  // A*: nothing drives faster than 90 km/h (25 m/s) in a straight line.
  const guess=(i:number)=>Math.max(0,this.gap(i,b)-60)/25;
  const heap=new Heap();
  for(const s of starts){const t=s.metres*1.25/4.7;if(t<time[s.node]){time[s.node]=t;heap.push(s.node,t+guess(s.node))}}
  let best=Infinity,last=-1;
  while(heap.size){
   const i=heap.pop();
   if(done[i])continue;done[i]=1;
   if(time[i]+guess(i)>=best)break;
   const end=finish.get(i);
   if(end!==undefined){const t=time[i]+end*1.25/4.7;if(t<best){best=t;last=i}}
   for(let e=this.first[i];e<this.first[i+1];e++){
    const j=this.to[e];if(done[j])continue;
    const kind=this.kind[e],over=kind>>6,c=kind&15;
    if(over&&avoid.includes(CROSSINGS[over]!))continue;
    // Drivers go round a toll motorway unless it saves real time; the bridges are priced separately.
    const t=time[i]+this.metres[e]/(SPEED[c]/3.6)*(kind&TOLL&&!over?1.5:1)+STOP[c];
    if(t<time[j]){time[j]=t;before[j]=i;edge[j]=e;heap.push(j,t+guess(j))}
   }
  }
  if(last<0)return null;
  let metres=(starts.find(s=>s.node===this.origin(last,before))?.metres||0)*1.25+(finish.get(last)||0)*1.25,seconds=0,crossing:Crossing|null=null,toll=0;
  for(let i=last;edge[i]>=0;i=before[i]){
   const e=edge[i],kind=this.kind[e],c=kind&15;
   metres+=this.metres[e];seconds+=this.metres[e]/(SPEED[c]/3.6)+STOP[c];
   if(kind>>6)crossing=CROSSINGS[kind>>6];else if(kind&TOLL)toll+=this.metres[e];
  }
  return {km:metres/1000,minutes:seconds/60,crossing,tollRoad:toll>300};
 }
 private origin(i:number,before:Int32Array){while(before[i]>=0)i=before[i];return i}
}
/** A binary heap of nodes by estimated time. */
class Heap{
 private ids:number[]=[];private keys:number[]=[];
 get size(){return this.ids.length}
 push(id:number,key:number){
  let i=this.ids.length;this.ids.push(id);this.keys.push(key);
  while(i){const p=(i-1)>>1;if(this.keys[p]<=key)break;this.ids[i]=this.ids[p];this.keys[i]=this.keys[p];i=p}
  this.ids[i]=id;this.keys[i]=key;
 }
 pop(){
  const top=this.ids[0],id=this.ids.pop()!,key=this.keys.pop()!,n=this.ids.length;
  if(n){
   let i=0;
   for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&this.keys[c+1]<this.keys[c])c++;if(this.keys[c]>=key)break;this.ids[i]=this.ids[c];this.keys[i]=this.keys[c];i=c}
   this.ids[i]=id;this.keys[i]=key;
  }
  return top;
 }
}

let network:Promise<RoadNetwork>|null=null;
/** Loads the network once per visit (1.2 MB, kept by the browser). */
export function loadRoads():Promise<RoadNetwork>{
 network??=(async()=>{
  const r=await fetch('/map/roads/istanbul-roads.bin',{signal:AbortSignal.timeout(45000)});
  if(!r.ok||!r.body)throw new Error('Road network '+r.status);
  const bytes=new Uint8Array(await r.arrayBuffer());
  // The file is a gzip; a server may already have unpacked it.
  const raw=bytes[0]===31&&bytes[1]===139?new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()):bytes;
  return new RoadNetwork(raw);
 })().catch(e=>{network=null;throw e});
 return network;
}
