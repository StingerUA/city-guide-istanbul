import {bind,FULLSCREEN,imageTexture,openGL,program,target,type Scene,type Target,type Uniforms} from './gl';
import {BOLT_FS,BOLT_VS,CLOUDS,NOISE,RAIN_FS,RAIN_VS,SCENE,SNOW_FS,SNOW_VS,SPLASH_FS,SPLASH_VS} from './weather-shaders';
import type {DayPhase} from './sun-time';
import type {WeatherEffect} from './weather-effect';

/**
 * Weather over the photo of Hagia Sophia, drawn on the graphics chip:
 * lit clouds with depth that pass behind the domes, the sun with rays or tonight's real moon phase,
 * rain that splashes on the roofs, snow that settles on them, fog, and lightning inside the clouds.
 * A change of weather (another city) flows over in about a second and a half.
 */
type Look={cover:number;dark:number;grey:number;sun:number;moon:number;stars:number;rain:number;snow:number;fog:number;white:number;shade:number;sat:number;bright:number;haze:number;gust:number;wind:number;thunder:number};

const CALM:Look={cover:0,dark:0,grey:0,sun:1,moon:1,stars:1,rain:0,snow:0,fog:0,white:0,shade:0,sat:1,bright:1,haze:0,gust:.7,wind:.045,thunder:0};

export function lookOf(fx:WeatherEffect,phase:DayPhase):Look{
 const night=phase==='night',i=fx.intensity,l:Look={...CALM};
 const sky:Record<WeatherEffect['sky'],Partial<Look>>={
  clear:{},
  fair:{cover:.33,shade:.10},
  partly:{cover:.46,sun:.9,shade:.20,stars:.8,moon:.95,sat:.97},
  cloudy:{cover:.70,dark:.12,grey:.30,sun:.35,moon:.55,stars:.25,shade:.16,sat:.86,bright:.93,haze:.3},
  overcast:{cover:.96,dark:.40,grey:.80,sun:0,moon:0,stars:0,sat:.70,bright:.83,haze:.8,gust:.9},
  fog:{cover:0,grey:.78,sun:.22,moon:.35,stars:0,fog:1,sat:.62,bright:.96,gust:.25,wind:.02},
 };
 Object.assign(l,sky[fx.sky]);
 if(fx.precip!=='none'){
  if(fx.showers)Object.assign(l,{cover:.82,dark:.30,grey:.55,sun:.12,stars:0,moon:.15,shade:0});
  if(fx.precip==='rain')Object.assign(l,{rain:[0,.42,.70,1][i],dark:Math.max(l.dark,[0,.34,.48,.64][i]),bright:[1,.84,.76,.68][i],sat:[1,.74,.66,.58][i],haze:[0,.5,.8,1.2][i],gust:[0,1,1.3,1.8][i],wind:.06});
  if(fx.precip==='sleet')Object.assign(l,{rain:[0,.26,.42,.60][i],snow:[0,.30,.45,.65][i],white:[0,.12,.2,.3][i],dark:.34,bright:.80,sat:.64,haze:1.1,gust:1.2});
  if(fx.precip==='snow')Object.assign(l,{snow:[0,.45,.72,1][i],white:[0,.55,.85,1][i],dark:night?.40:.16,bright:night?.88:.90,sat:.62,haze:[0,1,1.6,2.4][i],gust:.6,wind:.035});
 }
 if(fx.thunder)Object.assign(l,{thunder:1,cover:.98,dark:Math.max(l.dark,.74),grey:.9,bright:.62,sat:.55,sun:0,moon:0,stars:0,gust:2,wind:.085});
 if(phase==='morning')l.sun*=.72;// the pale morning sky needs less light
 // the lamps on the walls keep glowing in bad weather, and the city lights the clouds from below
 if(night)Object.assign(l,{sat:Math.max(l.sat,.86),bright:Math.max(l.bright,.90),dark:l.dark*.35,haze:l.haze*.6});
 return l;
}

type Vec3=[number,number,number];
/** A cloud picture, with the moment and the wind travel it was drawn for. */
type Sheet={t:Target;time:number;shift:number};
type Light={sunPos:[number,number];light:Vec3;sunCol:Vec3;ambTop:Vec3;ambLow:Vec3;glow:Vec3;fog:Vec3;greyTop:Vec3;greyLow:Vec3};
/** Light of each time of day, matched to the five photos. */
const LIGHT:Record<DayPhase,Light>={
 dawn:{sunPos:[.235,.80],light:[-.72,.34,.30],sunCol:[1.0,.62,.56],ambTop:[.38,.40,.58],ambLow:[.42,.33,.44],glow:[1,.52,.42],fog:[.72,.64,.74],greyTop:[.33,.34,.45],greyLow:[.56,.49,.57]},
 morning:{sunPos:[.395,.17],light:[-.55,.62,-.30],sunCol:[.98,.88,.74],ambTop:[.58,.68,.84],ambLow:[.56,.58,.64],glow:[1,.88,.64],fog:[.90,.89,.87],greyTop:[.50,.55,.62],greyLow:[.72,.73,.74]},
 noon:{sunPos:[.405,.115],light:[-.35,.80,-.32],sunCol:[1.0,.97,.92],ambTop:[.55,.69,.90],ambLow:[.50,.58,.70],glow:[1,.95,.80],fog:[.88,.90,.92],greyTop:[.46,.51,.58],greyLow:[.68,.71,.75]},
 evening:{sunPos:[.225,.775],light:[-.78,.28,.26],sunCol:[1.12,.62,.38],ambTop:[.42,.40,.60],ambLow:[.60,.38,.38],glow:[1,.56,.26],fog:[.80,.68,.66],greyTop:[.37,.35,.44],greyLow:[.60,.50,.52]},
 night:{sunPos:[.405,.205],light:[-.20,.80,.10],sunCol:[.27,.32,.44],ambTop:[.070,.082,.130],ambLow:[.165,.135,.135],glow:[.6,.7,1],fog:[.30,.31,.37],greyTop:[.060,.068,.100],greyLow:[.165,.150,.160]},
};
const unit=(v:Vec3):Vec3=>{const l=Math.hypot(...v);return[v[0]/l,v[1]/l,v[2]/l]};

/** 0 new moon, 0.25 first quarter, 0.5 full moon. */
export const moonPhase=(date:Date)=>{const d=(date.getTime()-Date.UTC(2000,0,6,18,14))/86400000/29.530588853;return d-Math.floor(d)};

const CYCLE=.5,STRIPS=6;// a fresh cloud picture twice a second, drawn in six light portions
const PAD=.05;// the cloud picture is a little wider on the side the wind comes from
const WARM=6;// pictures averaged before the scene is shown
const SEGMENTS=64;
/** Pace of the rain drops and their splashes; 1 was the speed of the first version. */
const RAIN_PACE=.27;

export type Weather=Scene&{set:(fx:WeatherEffect,instantly?:boolean)=>void};

export function createWeather(canvas:HTMLCanvasElement,{photo,mask,phase,trees=true,date=new Date()}:{photo:HTMLImageElement;mask:HTMLImageElement;phase:DayPhase;/** Trees stand in the lower left of the picture and sway. */trees?:boolean;date?:Date}):Weather|null{
 const context=openGL(canvas);if(!context)return null;
 const gl=context,night=phase==='night'?1:0,light=LIGHT[phase];
 gl.bindVertexArray(gl.createVertexArray());
 const noise=cloudNoise(gl);
 const clouds=program(gl,FULLSCREEN,CLOUDS),scene=program(gl,FULLSCREEN,SCENE);
 const rain=program(gl,RAIN_VS,RAIN_FS),splash=program(gl,SPLASH_VS,SPLASH_FS),snow=program(gl,SNOW_VS,SNOW_FS),bolt=program(gl,BOLT_VS,BOLT_FS);
 const photoTex=imageTexture(gl,photo),maskTex=imageTexture(gl,mask),skyline=imageTexture(gl,skylineOf(mask));
 clouds.sampler('uNoise',0);clouds.sampler('uBefore',3);
 scene.sampler('uNoise',0);scene.sampler('uPhoto',1);scene.sampler('uMask',2);scene.sampler('uCloudA',3);scene.sampler('uCloudB',4);
 rain.sampler('uSkyline',5);splash.sampler('uSkyline',5);bolt.sampler('uMask',2);
 bind(gl,0,noise,gl.TEXTURE_3D);

 let w=1,h=1,view:[number,number,number,number]=[0,0,1,1],scale=1;
 let look:Look={...CALM,sun:0},from:Look=look,goal:Look=look,since=-1,warm=0;
 // three cloud pictures: two are shown (one fading into the other) while the third is drawn
 let sheets:Sheet[]=[],strip=STRIPS,cycleStart=0,turn=0;
 let shift=7,before=-1;// how far the wind has carried the clouds
 let strikeAt=-1,nextStrike=0,flashPos:[number,number]=[.4,.3],split=0,total=0;

 const sun:Vec3=unit([(light.sunPos[0]-.5)*1.72,(.82-light.sunPos[1])*.72,1]);
 /** How far a cloud picture has to slide across the card to match the wind travel since it was drawn. */
 const slide=(s:Sheet)=>(shift-s.shift)/(1.95*1.72*view[2]);
 const cloudUniforms=(s:Sheet,before:Sheet,keep:number):Uniforms=>({uPad:PAD,uKeep:keep,uMoved:(s.shift-before.shift)/(1.95*1.72*view[2]),uView:view,uTime:s.time+140,uShift:s.shift,uCover:look.cover,uDark:look.dark,uJitter:(turn*.618)%1,
  uLight:unit(light.light),uSunDir:sun,uSunCol:dim(light.sunCol,night?1-look.cover*.55:1),uAmbTop:light.ambTop,uAmbLow:light.ambLow});
 /** Draws one horizontal strip of a cloud picture, averaged with the picture before it. */
 function paint(sheet:Sheet,before:Sheet,keep:number,part:number,parts:number){
  gl.bindFramebuffer(gl.FRAMEBUFFER,sheet.t.fbo);gl.viewport(0,0,sheet.t.w,sheet.t.h);
  gl.enable(gl.SCISSOR_TEST);const y0=Math.floor(sheet.t.h*part/parts),y1=Math.floor(sheet.t.h*(part+1)/parts);gl.scissor(0,y0,sheet.t.w,y1-y0);
  if(look.cover<.02){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}
  else{bind(gl,3,before.t.texture);clouds.use(cloudUniforms(sheet,before,keep));gl.drawArrays(gl.TRIANGLES,0,3)}
  gl.disable(gl.SCISSOR_TEST);
 }
 /** The next cloud picture becomes the newest one. */
 function advance(t:number){sheets=[sheets[1],sheets[2],sheets[0]];sheets[2].time=cycleStart=t;sheets[2].shift=shift;strip=0;turn++}

 function strike(time:number){
  const x=view[0]+view[2]*(.18+Math.random()*.6),end=.60+Math.random()*.16,main=zigzag([x,.02],[x+(Math.random()-.5)*.14,end],5,.15);
  const side:number[]=[];
  for(let i=0;i<3;i++){
   const at=main.slice((6+Math.floor(Math.random()*16))*4).slice(0,2) as [number,number],way=Math.random()<.5?-1:1;
   side.push(...zigzag(at,[at[0]+way*(.03+Math.random()*.07),Math.min(.74,at[1]+.10+Math.random()*.16)],3,.2));
  }
  const all=new Float32Array(SEGMENTS*4);all.set(main.slice(0,32*4));all.set(side.slice(0,(SEGMENTS-32)*4),32*4);
  split=32;total=32+side.length/4;flashPos=[x,.16];strikeAt=time;
  bolt.use();gl.uniform4fv(gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram,'uSeg[0]'),all);
 }
 /** Brightness of a strike over time: a flash, a dip, a second softer flash that fades. */
 const glow=(s:number)=>s<0||s>.75?0:s<.04?s/.04:s<.10?1-.75*(s-.04)/.06:s<.15?.25+.55*(s-.10)/.05:.8*Math.pow(1-(s-.15)/.60,2);

 const instances=(program_:{use:(v?:Uniforms)=>void},count:number,values:Uniforms)=>{if(count<1)return;program_.use(values);gl.drawArraysInstanced(gl.TRIANGLES,0,6,Math.round(count))};

 return{
  resize(cssW,cssH,cover){
   const dpr=Math.min(2,window.devicePixelRatio||1)*scale,cw=Math.max(1,Math.round(cssW*dpr)),ch=Math.max(1,Math.round(cssH*dpr));
   if(cover)view=cover;
   w=cssW;h=cssH;if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
   sheets.forEach(s=>s.t.free());
   const sw=scale<1?256:400,sh=Math.max(32,Math.round(sw*h/w/(1+PAD)));
   sheets=[0,1,2].map(()=>({t:target(gl,sw,sh,{fine:true}),time:0,shift}));warm=0;
  },
  set(fx,instantly=false){goal=lookOf(fx,phase);from=look;since=-1;if(instantly||warm<WARM){look=from=goal;warm=0}},
  draw(t){
   if(gl.isContextLost()||!sheets.length)return false;
   shift+=look.wind*Math.max(0,Math.min(.1,before<0?0:t-before));before=t;
   if(look!==goal){
    if(since<0)since=t;
    const k=Math.min(1,(t-since)/1.6),e=k*k*(3-2*k);
    look=k>=1?goal:Object.fromEntries((Object.keys(goal) as (keyof Look)[]).map(key=>[key,from[key]+(goal[key]-from[key])*e])) as Look;
   }
   if(warm<WARM){
    // the first pictures are averaged one per frame; the photo is still showing meanwhile
    advance(t);paint(sheets[2],sheets[1],warm?1-1/(warm+1):0,0,1);strip=STRIPS;
    if(++warm<WARM)return false;
    advance(t);paint(sheets[2],sheets[1],.7,0,1);strip=STRIPS;nextStrike=t+1.2+Math.random()*1.5;
   }
   if(t-cycleStart>=CYCLE||t<cycleStart){while(strip<STRIPS)paint(sheets[2],sheets[1],.55,strip++,STRIPS);advance(t)}
   if(strip<STRIPS)paint(sheets[2],sheets[1],.55,strip++,STRIPS);

   if(look.thunder>.9&&t>=nextStrike){strike(t);nextStrike=t+5+Math.random()*6}
   const flash=look.thunder>.5?glow(t-strikeAt):0;

   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);
   bind(gl,1,photoTex);bind(gl,2,maskTex);bind(gl,3,sheets[0].t.texture);bind(gl,4,sheets[1].t.texture);bind(gl,5,skyline);
   scene.use({uView:view,uTime:t+140,uBlend:Math.min(1,(t-cycleStart)/CYCLE),uDrift:[slide(sheets[0]),slide(sheets[1])],uSunPos:[Math.min(view[0]+view[2]*.9,Math.max(view[0]+view[2]*.1,light.sunPos[0])),light.sunPos[1]],uPx:view[3]/h,uPad:PAD,
    uCover:look.cover,uDark:look.dark,uGrey:look.grey,uSun:night?0:look.sun,uMoon:night?look.moon:0,uStars:night?look.stars:0,uRain:look.rain,uFog:look.fog,uWhite:look.white,uShade:night?0:look.shade,
    uSat:look.sat,uBright:look.bright,uHaze:look.haze,uGust:trees?look.gust:0,uNight:night,uMoonPhase:moonPhase(date),uFlash:flash,uFlashPos:flashPos,uGlow:light.glow,uFogCol:light.fog,
    uGreyTop:dim(light.greyTop,1-look.dark*.45),uGreyLow:dim(light.greyLow,1-look.dark*.35)});
   gl.drawArrays(gl.TRIANGLES,0,3);

   const falling=look.rain>.01||look.snow>.01;
   if(falling||flash>0){
    gl.enable(gl.BLEND);
    const u=Math.min(h/150,1.9),area=Math.max(.6,w*h/52000),common={uSize:[w,h],uTime:t+37,uView:view,uUnit:u};
    if(flash>0){
     gl.blendFunc(gl.ONE,gl.ONE);gl.blendEquation(gl.MAX);
     bolt.use({uSize:[w,h],uView:view,uLight:flash,uWide:1.05*u,uFirst:0});gl.drawArraysInstanced(gl.TRIANGLES,0,6,split);
     bolt.use({uWide:.55*u,uLight:flash*.7,uFirst:split});gl.drawArraysInstanced(gl.TRIANGLES,0,6,total-split);
     gl.blendEquation(gl.FUNC_ADD);
    }
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    if(look.rain>.01){
     const slant=.10+.10*look.gust,n=Math.min(800,(60+400*look.rain*look.rain)*area*(1+slant*h/w)),tone=night?[.70,.74,.84]:[.93,.95,1];
     instances(splash,n,{...common,uTime:(t+37)*RAIN_PACE,uWind:slant,uAmount:.55+.35*look.rain,uTone:tone});
     instances(rain,n,{...common,uTime:(t+37)*RAIN_PACE,uWind:slant,uAmount:.62+.38*look.rain,uTone:tone});
    }
    if(look.snow>.01)instances(snow,Math.min(640,(70+330*look.snow)*area),{...common,uWind:.16+.14*look.gust,uAmount:1,uTone:night?[.86,.88,.94]:[1,1,1]});
    gl.disable(gl.BLEND);
   }
   return true;
  },
  lighter(){if(scale>.5){scale*=.72;this.resize(w,h)}},
  dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()},
 };
}

const dim=(c:Vec3,k:number):Vec3=>[c[0]*k,c[1]*k,c[2]*k];

/** The repeating 64×64×64 cloud noise, computed once on the graphics chip. */
function cloudNoise(gl:WebGL2RenderingContext){
 const n=64,tex=gl.createTexture()!;bind(gl,0,tex,gl.TEXTURE_3D);gl.texStorage3D(gl.TEXTURE_3D,4,gl.RGBA8,n,n,n);
 for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,p,gl.REPEAT);
 gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 const make=program(gl,FULLSCREEN,NOISE),fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,n,n);
 for(let z=0;z<n;z++){gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,0,z);make.use({uZ:(z+.5)/n});gl.drawArrays(gl.TRIANGLES,0,3)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);
 bind(gl,0,tex,gl.TEXTURE_3D);gl.generateMipmap(gl.TEXTURE_3D);
 return tex;
}

/** Height of the roofs and tree tops for every column of the photo (a one-pixel-high picture). */
function skylineOf(mask:HTMLImageElement){
 const c=document.createElement('canvas'),w=c.width=480,h=c.height=256,g=c.getContext('2d',{willReadFrequently:true})!;
 g.drawImage(mask,0,0,w,h);const px=g.getImageData(0,0,w,h).data;
 const row=new ImageData(w,1);
 for(let x=0;x<w;x++){let y=0;while(y<h-1&&px[(y*w+x)*4+3]>110)y++;row.data.set([y,y,y,255],x*4)}
 return row;
}

/** Lightning: a line broken in half again and again, each time shifted sideways. Returns x0,y0,x1,y1 per piece. */
function zigzag(a:[number,number],b:[number,number],depth:number,bend:number){
 let points=[a,b];
 for(let d=0;d<depth;d++){
  const next:[number,number][]=[points[0]];
  for(let i=1;i<points.length;i++){
   const[p,q]=[points[i-1],points[i]],l=Math.hypot(q[0]-p[0],q[1]-p[1]),s=(Math.random()-.5)*2*bend*l;
   next.push([(p[0]+q[0])/2+s*.9,(p[1]+q[1])/2+s*.25],q);
  }
  points=next;
 }
 return points.slice(1).flatMap((q,i)=>[...points[i],...q]);
}
