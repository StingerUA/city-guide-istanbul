'use client';
import {useEffect,useRef} from 'react';
import {PhotoCrossfade} from '@/components/photo-crossfade';
import type {DayPhase} from '@/lib/sun-time';
import type {WeatherEffect} from '@/lib/weather-effect';

/**
 * Weather card background: Hagia Sophia at the current time of day in Istanbul,
 * with the current weather drawn over it.
 * - sky layer (masked to the sky, so it stays behind the building and the trees):
 *   grey overcast, the sun, drifting clouds, stars on clear nights, lightning bolts
 * - front layer: rain with splashes, sleet, snow; fog drifts through the whole scene
 * Animation pauses when the card is off screen or the tab is hidden, and is drawn
 * once without movement or flashes for people who turn off motion.
 */
const src=(name:string,w:number)=>`/images/mosque/mosque-${name}-${w}.webp`;

export function WeatherScene({phase,effect}:{phase:DayPhase|null;effect:WeatherEffect|null}){
 const root=useRef<HTMLDivElement>(null),sky=useRef<HTMLCanvasElement>(null),front=useRef<HTMLCanvasElement>(null),flash=useRef<HTMLDivElement>(null);
 const p=phase||'noon';
 const key=effect?[effect.sky,effect.precip,effect.intensity,effect.thunder?1:0].join(':'):'none';
 const sunny=!!effect&&(effect.sky==='clear'||effect.sky==='fair'||effect.sky==='partly')&&(p==='morning'||p==='noon');
 useEffect(()=>{
  if(!effect||!root.current||!sky.current||!front.current||!flash.current)return;
  return startWeather({root:root.current,sky:sky.current,front:front.current,flash:flash.current},effect,p);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,p]);
 return <div ref={root} className="wx-scene" data-phase={p} data-sky={effect?.sky||'none'} data-precip={effect?.precip||'none'}
  data-intensity={effect?.intensity||0} data-thunder={effect?.thunder?'':undefined} aria-hidden="true">
  <div className="wx-photo"><PhotoCrossfade name={phase} src={src} widths={[720,1440]} sizes="(min-width:1100px) 480px, calc(100vw - 32px)"/></div>
  <div className="wx-sky"><div className="wx-overcast"/>{sunny&&<div className="wx-sun"/>}<canvas ref={sky}/></div>
  {effect?.sky==='fog'&&<div className="wx-fog"><i/><i/><i/></div>}
  <div className="wx-scrim"/>
  <canvas ref={front} className="wx-front"/>
  <div ref={flash} className="wx-flash"/>
 </div>;
}

type Els={root:HTMLElement;sky:HTMLCanvasElement;front:HTMLCanvasElement;flash:HTMLElement};
type Drop={x:number;y:number;z:number;len:number;speed:number;ground:number};
type Flake={x:number;y:number;z:number;r:number;speed:number;ph:number;freq:number;amp:number};
type Splash={x:number;y:number;z:number;t:number};
type CloudP={x:number;y:number;s:number;speed:number;alpha:number;sprite:HTMLCanvasElement};
type Star={x:number;y:number;r:number;a:number;sp:number;ph:number};
type Point=[number,number];

const rand=(a:number,b:number)=>a+Math.random()*(b-a);
const WIND=0.2;// rain slant: horizontal movement per unit of fall

function startWeather(els:Els,fx:WeatherEffect,phase:DayPhase){
 const skyCtx=els.sky.getContext('2d'),frontCtx=els.front.getContext('2d');
 if(!skyCtx||!frontCtx)return;
 const sctx:CanvasRenderingContext2D=skyCtx,fctx:CanvasRenderingContext2D=frontCtx;
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const night=phase==='night';
 const sprites=cloudSprites(fx,phase),flakeSprite=softDot();
 let w=0,h=0,drops:Drop[]=[],flakes:Flake[]=[],splashes:Splash[]=[],clouds:CloudP[]=[],stars:Star[]=[];
 let t=0,last=0,raf=0,running=false,visible=true;
 // lightning
 let nextStrike=rand(1.5,3.5),strikeT=-1,bolt:Point[][]=[];

 const unit=()=>h/150;// sizes and speeds are tuned for a 150 px tall card
 function newDrop(anyHeight:boolean):Drop{
  const z=Math.random(),len=(9+15*z)*unit();
  return{x:rand(-h*WIND,w),y:anyHeight?rand(-len,h):rand(-h*0.25,-len),z,len,speed:(420+560*z)*unit(),ground:h*(0.78+0.2*z)};
 }
 function newFlake(anyHeight:boolean):Flake{
  const z=Math.random();
  return{x:rand(0,w),y:anyHeight?rand(-4,h):rand(-h*0.2,-4),z,r:(0.7+1.7*z)*unit(),speed:(16+38*z)*unit(),ph:rand(0,6.3),freq:rand(0.5,1.3),amp:(6+12*z)*unit()};
 }
 function populate(){
  const area=Math.max(0.6,w*h/52000);// a phone card (≈350×150) is 1
  const n=(rain:number[],snow:number[])=>({r:Math.round(rain[fx.intensity]*area),s:Math.round(snow[fx.intensity]*area)});
  const c=fx.precip==='rain'?n([0,50,100,190],[0,0,0,0]):fx.precip==='sleet'?n([0,32,60,100],[0,14,24,40]):fx.precip==='snow'?n([0,0,0,0],[0,38,70,120]):{r:0,s:0};
  drops=Array.from({length:c.r},()=>newDrop(true));
  flakes=Array.from({length:c.s},()=>newFlake(true));
  splashes=[];
  const count={clear:0,fair:2,partly:4,cloudy:6,overcast:8,fog:0}[fx.sky]+(fx.thunder?2:0);
  clouds=Array.from({length:count},(_,i)=>{
   const sprite=sprites[i%sprites.length];
   const big=fx.sky==='overcast'||fx.thunder;
   const s=(big?rand(0.75,1.15):fx.sky==='cloudy'?rand(0.6,0.95):rand(0.38,0.62))*w/sprite.width;
   return{sprite,s,x:rand(-0.4,1)*w,y:(big?rand(-0.42,0.15):rand(-0.3,0.22))*h,speed:rand(4,11)*w/350,alpha:big?rand(0.75,0.95):rand(0.6,0.9)};
  });
  stars=night&&(fx.sky==='clear'||fx.sky==='fair'||fx.sky==='partly')?Array.from({length:Math.round(30*area)},()=>({x:rand(0,w),y:rand(0,h*0.62),r:rand(0.35,1.05),a:rand(0.35,0.9),sp:rand(0.8,2.2),ph:rand(0,6.3)})):[];
 }
 function layout(){
  const r=els.root.getBoundingClientRect();
  if(r.width<1||r.height<1)return;
  const dpr=Math.min(2,window.devicePixelRatio||1),resized=Math.abs(r.width-w)>1||Math.abs(r.height-h)>1;
  w=r.width;h=r.height;
  for(const [c,ctx] of [[els.sky,sctx],[els.front,fctx]] as const){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
  if(resized)populate();
 }

 function step(dt:number){
  t+=dt;
  for(const d of drops){
   d.y+=d.speed*dt;d.x+=d.speed*dt*WIND;
   if(d.y>=d.ground){if(d.z>0.4&&splashes.length<80)splashes.push({x:d.x,y:d.ground,z:d.z,t:0});Object.assign(d,newDrop(false))}
  }
  for(const s of splashes)s.t+=dt;
  splashes=splashes.filter(s=>s.t<0.28);
  for(const f of flakes){f.y+=f.speed*dt;f.x+=(Math.cos(t*f.freq+f.ph)*f.amp*0.6+6*unit())*dt;if(f.y>h+4||f.x>w+8)Object.assign(f,newFlake(false))}
  for(const c of clouds){c.x+=c.speed*dt;const cw=c.sprite.width*c.s;if(c.x>w)c.x=-cw-rand(0,w*0.25)}
  if(fx.thunder&&!reduce){
   if(strikeT<0&&t>=nextStrike){strikeT=0;bolt=makeBolt(w,h)}
   if(strikeT>=0){strikeT+=dt;if(strikeT>0.5){strikeT=-1;nextStrike=t+rand(5,11)}}
  }
 }
 function boltLight(){
  if(strikeT<0)return 0;
  const s=strikeT;return s<0.05?1:s<0.09?0.15:s<0.16?0.85:Math.max(0,0.7*(1-(s-0.16)/0.32));
 }

 function draw(){
  // sky: stars, clouds, lightning (masked to the sky by CSS)
  sctx.clearRect(0,0,w,h);
  for(const s of stars){sctx.globalAlpha=s.a*(reduce?0.8:0.55+0.45*Math.sin(t*s.sp+s.ph));sctx.fillStyle='#fff';sctx.beginPath();sctx.arc(s.x,s.y,s.r,0,6.3);sctx.fill()}
  const light=boltLight();
  for(const c of clouds){sctx.globalAlpha=Math.min(1,c.alpha+light*0.2);sctx.drawImage(c.sprite,c.x,c.y,c.sprite.width*c.s,c.sprite.height*c.s)}
  sctx.globalAlpha=1;
  if(light>0&&bolt.length){
   sctx.save();sctx.lineCap='round';sctx.lineJoin='round';sctx.shadowColor=`rgba(200,185,255,${light})`;sctx.shadowBlur=16;
   bolt.forEach((path,i)=>{sctx.strokeStyle=`rgba(245,242,255,${light*(i?0.7:1)})`;sctx.lineWidth=(i?1.1:2.3)*unit();sctx.beginPath();path.forEach(([x,y],j)=>j?sctx.lineTo(x,y):sctx.moveTo(x,y));sctx.stroke()});
   sctx.restore();
  }
  els.flash.style.opacity=String(light*0.38);
  // front: rain with splashes, snow
  fctx.clearRect(0,0,w,h);
  if(drops.length){
   fctx.lineCap='round';
   const tone=night?'210,218,240':'236,242,255';
   for(const [lo,hi,width,alpha] of [[0,0.4,0.7,0.22],[0.4,0.75,1,0.34],[0.75,1.01,1.4,0.5]] as const){
    fctx.strokeStyle=`rgba(${tone},${alpha})`;fctx.lineWidth=width*unit();fctx.beginPath();
    for(const d of drops)if(d.z>=lo&&d.z<hi){fctx.moveTo(d.x,d.y);fctx.lineTo(d.x-d.len*WIND,d.y-d.len)}
    fctx.stroke();
   }
   fctx.strokeStyle=`rgba(${tone},0.55)`;fctx.lineWidth=0.8*unit();
   for(const s of splashes){
    const k=s.t/0.28,r=(1+4.5*s.z*k)*unit();
    fctx.globalAlpha=(1-k)*0.8;fctx.beginPath();fctx.ellipse(s.x,s.y,r,r*0.32,0,0,6.3);fctx.stroke();
    const hop=Math.sin(Math.PI*k)*4*s.z*unit();fctx.fillStyle=`rgba(${tone},0.7)`;
    fctx.fillRect(s.x-r*0.9,s.y-hop,1,1);fctx.fillRect(s.x+r*0.8,s.y-hop*0.8,1,1);
   }
   fctx.globalAlpha=1;
  }
  for(const f of flakes){fctx.globalAlpha=0.55+0.45*f.z;const d=f.r*3.2;fctx.drawImage(flakeSprite,f.x-d/2,f.y-d/2,d,d)}
  fctx.globalAlpha=1;
 }

 function frame(now:number){
  const dt=Math.min(0.05,Math.max(0,(now-last)/1000));last=now;
  step(dt);draw();raf=requestAnimationFrame(frame);
 }
 const animated=()=>!reduce&&(drops.length+flakes.length+clouds.length+stars.length>0||fx.thunder);
 function update(){
  const go=visible&&!document.hidden&&animated();
  if(go&&!running){running=true;last=performance.now();raf=requestAnimationFrame(frame)}
  else if(!go&&running){running=false;cancelAnimationFrame(raf);els.flash.style.opacity='0'}
 }
 const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;update()});
 const ro=new ResizeObserver(()=>{layout();if(!running)draw()});
 const onVisibility=()=>update();
 layout();draw();
 io.observe(els.root);ro.observe(els.root);document.addEventListener('visibilitychange',onVisibility);update();
 return()=>{cancelAnimationFrame(raf);running=false;io.disconnect();ro.disconnect();document.removeEventListener('visibilitychange',onVisibility);els.flash.style.opacity='0';
  sctx.clearRect(0,0,w,h);fctx.clearRect(0,0,w,h)};
}

/** A jagged bolt from the top of the sky with one or two side branches. */
function makeBolt(w:number,h:number):Point[][]{
 const x0=w*rand(0.18,0.62),yEnd=h*rand(0.5,0.68),steps=11+Math.floor(Math.random()*4);
 const main:Point[]=[[x0,-6]];
 for(let i=1;i<=steps;i++){const [px]=main[i-1];main.push([px+rand(-1,1)*w*0.035+w*0.004,-6+(yEnd+6)*i/steps])}
 const paths=[main];
 for(let b=0;b<1+Math.round(Math.random());b++){
  const start=main[3+Math.floor(Math.random()*(steps-5))],dir=Math.random()<0.5?-1:1,branch:Point[]=[start];
  for(let i=1;i<6;i++){const [px,py]=branch[i-1];branch.push([px+dir*rand(0.4,1.2)*w*0.025,py+rand(0.5,1)*h*0.05])}
  paths.push(branch);
 }
 return paths;
}

/** A snowflake: a small soft white dot. */
function softDot(){
 const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');
 if(g){const gr=g.createRadialGradient(16,16,0,16,16,16);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.35,'rgba(255,255,255,.85)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,32,32)}
 return c;
}

/** Soft cumulus puffs drawn once into small canvases, tinted for the weather and time of day. */
function cloudSprites(fx:WeatherEffect,phase:DayPhase):HTMLCanvasElement[]{
 const heavy=fx.sky==='overcast'||fx.precip!=='none'||fx.thunder;
 const tone=phase==='night'?(heavy?'46,50,62':'74,82,104')
  :phase==='dawn'?(heavy?'116,110,128':'255,218,206')
  :phase==='evening'?(heavy?'124,106,112':'255,206,176')
  :heavy?(fx.thunder?'84,90,104':'126,134,148'):fx.sky==='cloudy'?'220,224,230':'255,255,255';
 const shade=heavy?0.4:phase==='night'?0.3:0.18;
 return [1,2,3].map(seed=>{
  const c=document.createElement('canvas');c.width=360;c.height=150;
  const g=c.getContext('2d');if(!g)return c;
  let s=seed*9301+49297;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  const puffs=13+Math.floor(rnd()*6);
  for(let i=0;i<puffs;i++){
   const u=rnd(),px=40+u*280,arch=Math.sin(u*Math.PI);
   const py=92-arch*34+(rnd()-0.5)*18,r=18+arch*30+rnd()*16;
   const gr=g.createRadialGradient(px,py,r*0.1,px,py,r);
   gr.addColorStop(0,`rgba(${tone},0.95)`);gr.addColorStop(0.55,`rgba(${tone},0.62)`);gr.addColorStop(1,`rgba(${tone},0)`);
   g.fillStyle=gr;g.beginPath();g.arc(px,py,r,0,6.3);g.fill();
  }
  g.globalCompositeOperation='source-atop';
  const sh=g.createLinearGradient(0,50,0,140);sh.addColorStop(0,'rgba(0,0,0,0)');sh.addColorStop(1,`rgba(18,22,34,${shade})`);
  g.fillStyle=sh;g.fillRect(0,0,360,150);
  return c;
 });
}
