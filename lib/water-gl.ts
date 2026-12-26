import {bind,FULLSCREEN,imageTexture,openGL,program,target,type Scene,type View} from './gl';

/**
 * Moving water for the Bosphorus photo in the home header.
 *
 * 1. `SEA` draws a small tile of a real sea surface: a sum of waves of many lengths and directions,
 *    each travelling at its natural speed (long waves run faster than ripples).
 * 2. `WATER` lays that tile on the strait in perspective and redraws the photo's own water with it:
 *    the soft reflections (sky, bridge lights) stay in place and break up on the waves, the photographed
 *    waves drift with the current, and light catches the crests.
 */
/** Where the photo's horizon and shoreline are, as fractions of its height. */
export const HORIZON=.646,SHORE=.674;

const TILE=128,WAVES=30;
/** Pace of the water: 1 is the speed of real waves, half of it reads calmer behind the text of the home page. */
const PACE=.5;

const SEA=`#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform float uTime;uniform vec4 uWave[${WAVES}];
void main(){
 vec2 slope=vec2(0.);float height=0.;
 for(int i=0;i<${WAVES};i++){
  vec4 w=uWave[i];float k=length(w.xy);
  float a=6.2831853*dot(w.xy,v)-uTime*1.9*sqrt(k)+w.w;
  slope+=w.xy*w.z*cos(a);height+=w.z*k*sin(a);
 }
 o=vec4(.5+slope*.5,.5+height*.25,1.);
}`;

const WATER=`#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D uSea,uFrom,uTo;
uniform vec4 uView;// part of the photo's width shown (x,w) and of the water's height (y,h)
uniform float uTime,uMix,uAspect;uniform vec2 uNight;// night amount of the old and the new photo
const float HOR=${HORIZON.toFixed(4)},SHORE=${SHORE.toFixed(4)};
vec2 slopeAt(vec2 p){return texture(uSea,p,-.8).xy*2.-1.;}
vec3 water(sampler2D photo,vec2 uv,vec2 n,vec2 ripple,float d,float night){
 // reflections: the smooth part of the photo, shifted by the slope of the waves
 float near=smoothstep(.0,.5,uv.y);
 vec2 shift=n*mix(vec2(.012,.06),vec2(.022,.13),night)*mix(.55,1.,near);
 float soft=mix(3.6,2.2,night);
 vec3 still=textureLod(photo,uv,soft).rgb,base=textureLod(photo,clamp(uv+shift,vec2(.002),vec2(.998)),soft).rgb;
 // the photographed waves, carried along by the current in two overlapping steps so they never jump
 float cycle=uTime*.19+textureLod(photo,vec2(uv.x,.5),6.).g;
 vec2 flow=vec2(.030/uAspect*(.35+2.6*d),.10*d*(.25+2.6*d));
 float a=fract(cycle),b=fract(cycle+.5),wa=1.-abs(a*2.-1.),wb=1.-wa;
 vec2 wobble=(n*.7+ripple*.3)*vec2(.006,.030)*(.3+2.*d);
 vec3 da=texture(photo,uv+wobble-flow*(a-.5)).rgb-textureLod(photo,uv+wobble-flow*(a-.5),soft).rgb;
 vec3 db=texture(photo,uv+wobble-flow*(b-.5)+vec2(.031,0.)).rgb-textureLod(photo,uv+wobble-flow*(b-.5)+vec2(.031,0.),soft).rgb;
 vec3 c=base+(da*wa+db*wb)/sqrt(wa*wa+wb*wb)*mix(1.12,.7,night);
 // slopes turned to the viewer show the dark depth, slopes turned away show the sky
 float tilt=n.y*.6+ripple.y*.6;
 float lum=dot(still,vec3(.3,.59,.11));
 c*=1.+clamp(tilt,-.8,1.1)*mix(.33,.52,night);
 // light on the crests
 float crest=smoothstep(.34,1.15,tilt+ripple.x*.3);
 vec3 tint=still/max(max(still.r,max(still.g,still.b)),.02);
 c+=crest*mix(mix(vec3(1.),tint,.62)*(.03+.28*lum),tint*(.05+1.3*lum),night);
 return c;
}
void main(){
 vec2 uv=vec2(uView.x+v.x*uView.y,uView.z+v.y*uView.w);
 float d=(SHORE-HOR)+uv.y*(1.-SHORE);// distance below the horizon
 vec2 p=vec2((uv.x-.5)*uAspect,.62)/d;
 vec2 n=slopeAt(p*.21+vec2(.010,.006)*uTime)*.95+slopeAt(vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8)*.085)*.5;
 vec2 ripple=slopeAt(vec2(p.x*.9+p.y*.43,p.y*.9-p.x*.43)*.57-vec2(.030,.019)*uTime);
 vec2 fine=slopeAt(vec2(p.x*.96-p.y*.28,p.y*.96+p.x*.28)*1.45+vec2(.041,-.052)*uTime);
 ripple=ripple*.8+fine*.62;
 // broad gusts of wind: some patches of the strait are rougher than others
 float gust=.72+.55*smoothstep(-.35,.45,slopeAt(p*.013+vec2(.0035,.002)*uTime).y);
 n*=gust;ripple*=gust;
 vec3 c=water(uTo,uv,n,ripple,d,uNight.y);
 if(uMix<1.)c=mix(water(uFrom,uv,n,ripple,d,uNight.x),c,uMix);
 float edge=smoothstep(0.,.045,uv.y);// calm line along the shore, so the houses never wobble
 o=vec4(clamp(c,0.,1.),1.)*edge;
}`;

/** Waves of the tile: whole numbers of waves per tile side, so it repeats without a seam. */
function waves(){
 let s=20261224;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
 const out=new Float32Array(WAVES*4),wind=1.12;let energy=0;
 for(let i=0;i<WAVES;i++){
  const k=1.6*Math.pow(15/1.6,i/(WAVES-1)),angle=wind+(rnd()+rnd()-1)*(0.75+0.6*i/WAVES);
  let x=Math.round(Math.cos(angle)*k),y=Math.round(Math.sin(angle)*k);if(!x&&!y){x=1;y=1}
  const length=Math.hypot(x,y),amplitude=Math.pow(length,-1.18)*(0.7+0.6*rnd());
  out.set([x,y,amplitude,rnd()*6.283],i*4);energy+=(amplitude*length)**2/2;
 }
 const scale=.34*Math.SQRT2/Math.sqrt(energy);
 for(let i=0;i<WAVES;i++)out[i*4+2]*=scale;
 return out;
}

export type Water=Scene&{photo:(img:HTMLImageElement,night:boolean)=>void};

export function createWater(canvas:HTMLCanvasElement):Water|null{
 const context=openGL(canvas);if(!context)return null;
 const gl=context;
 const sea=program(gl,FULLSCREEN,SEA),water=program(gl,FULLSCREEN,WATER);
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 const tile=target(gl,TILE,TILE,{repeat:true,mipmaps:true});
 const anisotropic=gl.getExtension('EXT_texture_filter_anisotropic');
 if(anisotropic){bind(gl,0,tile.texture);gl.texParameterf(gl.TEXTURE_2D,anisotropic.TEXTURE_MAX_ANISOTROPY_EXT,4)}
 sea.use();{const p=gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram;gl.uniform4fv(gl.getUniformLocation(p,'uWave[0]'),waves())}
 water.sampler('uSea',0);water.sampler('uFrom',1);water.sampler('uTo',2);
 let from:WebGLTexture|null=null,to:WebGLTexture|null=null,night:[number,number]=[0,0],aspect=1,mix=1,mixFrom=-1;
 let view:View=[0,1,0,1],size:[number,number]=[1,1],scale=1;
 const apply=()=>{
  const dpr=Math.min(2,window.devicePixelRatio||1)*scale,w=Math.max(1,Math.round(size[0]*dpr)),h=Math.max(1,Math.round(size[1]*dpr));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 };
 return{
  resize(w,h,v){size=[w,h];if(v)view=v;apply()},
  photo(img,isNight){
   // only the water is needed, so the city never bleeds into the reflections
   const top=Math.round(img.naturalHeight*SHORE),crop=document.createElement('canvas');
   crop.width=img.naturalWidth;crop.height=img.naturalHeight-top;
   crop.getContext('2d')!.drawImage(img,0,-top);
   if(from)gl.deleteTexture(from);
   from=to;to=imageTexture(gl,crop,{mipmaps:true});aspect=img.naturalWidth/img.naturalHeight;
   night=[night[1],isNight?1:0];mix=from?0:1;mixFrom=-1;
  },
  draw(t){
   if(!to||gl.isContextLost())return false;
   if(mix<1){if(mixFrom<0)mixFrom=t;mix=Math.min(1,(t-mixFrom)/.8)}
   gl.bindFramebuffer(gl.FRAMEBUFFER,tile.fbo);gl.viewport(0,0,TILE,TILE);
   sea.use({uTime:t*PACE});gl.drawArrays(gl.TRIANGLES,0,3);
   bind(gl,0,tile.texture);gl.generateMipmap(gl.TEXTURE_2D);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);
   bind(gl,1,from||to);bind(gl,2,to);
   water.use({uTime:t*PACE,uMix:mix*mix*(3-2*mix),uAspect:aspect,uNight:night,uView:view});
   gl.drawArrays(gl.TRIANGLES,0,3);
   if(mix===1&&from){gl.deleteTexture(from);from=null}
   return true;
  },
  lighter(){if(scale>.5){scale*=.75;apply()}},
  dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()},
 };
}
