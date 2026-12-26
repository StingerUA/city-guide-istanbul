/** Shaders of the weather card (lib/weather-gl.ts). Photo coordinates run 0..1 from the top left corner. */

/** One slice of a repeating 3D cloud noise: r = billowy shapes, g/b/a = finer and finer cells. */
export const NOISE=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform float uZ;
vec3 hash(vec3 p,float n){p=mod(p,n);uvec3 q=uvec3(ivec3(p))*uvec3(1597334673u,3812015801u,2798796415u);
 uint h=q.x^q.y^q.z;return vec3(uvec3(h,h*1597334673u,h*3812015801u)*uvec3(1u,48271u,16807u))/4294967295.;}
float cells(vec3 p,float n){p*=n;vec3 i=floor(p),f=p-i;float d=1.;
 for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 g=vec3(x,y,z),r=g+hash(i+g,n)-f;d=min(d,dot(r,r));}
 return 1.-sqrt(d);}
float grad(vec3 i,vec3 f,vec3 c,float n){return dot(hash(i+c,n)*2.-1.,f-c);}
float perlin(vec3 p,float n){p*=n;vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);vec2 e=vec2(0,1);
 return mix(mix(mix(grad(i,f,e.xxx,n),grad(i,f,e.yxx,n),u.x),mix(grad(i,f,e.xyx,n),grad(i,f,e.yyx,n),u.x),u.y),
  mix(mix(grad(i,f,e.xxy,n),grad(i,f,e.yxy,n),u.x),mix(grad(i,f,e.xyy,n),grad(i,f,e.yyy,n),u.x),u.y),u.z);}
void main(){vec3 p=vec3(v,uZ);
 float w4=cells(p,4.),w8=cells(p,8.),w16=cells(p,16.),w24=cells(p,24.);
 float f=perlin(p,4.)+.5*perlin(p,8.)+.25*perlin(p,16.);
 float a=w4*.625+w8*.25+w16*.125;
 o=vec4(clamp((f*.75+.5)*.55+a*.55,0.,1.),w4,w8*.6+w16*.4,w16*.5+w24*.5);
}`;

/**
 * Clouds with real depth, lit by the sun. Drawn small and seldom: they are soft and slow.
 * The noise is a repeating cube, and nothing of that may show in the sky: it is read turned at odd
 * angles and at two sizes that never line up, large gaps come from waves that do not repeat, distant
 * clouds melt into an even layer, and every new picture is averaged with the ones before it.
 */
export const CLOUDS=`#version 300 es
precision highp float;precision highp sampler3D;in vec2 v;out vec4 o;
uniform sampler3D uNoise;uniform sampler2D uBefore;uniform vec4 uView;uniform float uTime,uCover,uDark,uShift,uJitter,uPad,uKeep,uMoved;
uniform vec3 uLight,uSunDir,uSunCol,uAmbTop,uAmbLow;
const float LOW=1.,TOP=2.05;const int STEPS=34;
const mat3 R1=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60),R2=mat3(-.5706,.7988,.1899,-.6428,-.5842,.4956,.5068,.1607,.8470);
float remap(float x,float a,float b){return clamp((x-a)/(b-a),0.,1.);}
/** Where the sky is full and where it opens up: 0..1, smooth and never repeating. */
float field(vec2 p){
 p+=vec2(sin(p.y*.53+1.3+uTime*.006),sin(p.x*.47+4.1-uTime*.005))*1.15;
 float a=sin(dot(p,vec2(.83,.31))+uTime*.009)+sin(dot(p,vec2(-.42,.97))*1.31+2.1)+sin(dot(p,vec2(.61,-.79))*1.93+.7)*.8+sin(dot(p,vec2(.97,.24))*2.87+5.2)*.55;
 return .5+a*.17;
}
float coverAt(vec3 p,float calm){return clamp(uCover*1.02+(field(p.xz+vec2(-uShift,uShift*.35))-.5)*1.05*(1.-uCover*.62)*(1.-calm),0.,1.);}
float thick(vec3 p,float cover,float lod,float far,bool fine){
 float h=(p.y-LOW)/(TOP-LOW);if(h<=0.||h>=1.)return 0.;
 vec3 q=vec3(p.x-uShift,p.y*1.18,p.z+uShift*.35);
 float shape=textureLod(uNoise,R1*q*.231+vec3(0.,uTime*.0022,.13),lod).r*.60+textureLod(uNoise,R2*q*.377+vec3(.37,0.,uTime*.0031),lod).r*.40;
 shape=.55+(shape-.55)*1.34;
 float body=smoothstep(0.,.13,h)*smoothstep(1.,mix(.22,.75,cover),h);
 float d=remap(shape*mix(.72,1.,body)*body,1.-cover*.88,1.-cover*.88+.36);
 if(fine&&d>0.&&far<1.){
  vec3 n=textureLod(uNoise,R2*q*.97-vec3(0.,uTime*.009,0.),lod).gba,m=textureLod(uNoise,R1*q*1.63+vec3(uTime*.007,.4,0.),lod).gba;
  float e=n.x*.34+n.y*.24+m.x*.22+m.y*.12+n.z*.08;
  d=remap(d,mix(e,1.-e,clamp(h*4.,0.,1.))*mix(.90,.62,cover)*(1.-d*.45)*(1.-far),1.);
 }
 return mix(d,smoothstep(.42,1.,cover)*.42*body,far);
}
float hg(float c,float g){float g2=g*g;return (1.-g2)/pow(1.+g2-2.*g*c,1.5)*.25;}
void main(){
 vec2 at=vec2(v.x*(1.+uPad)-uPad,v.y),uv=uView.xy+at*uView.zw;
 vec3 dir=normalize(vec3((uv.x-.5)*1.72,max((.82-uv.y)*.72,.018)+.012,1.));
 float a=LOW/dir.y,b=min(TOP/dir.y,a+4.2);
 float dt=(b-a)/float(STEPS),jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJitter);
 float t=a+dt*jitter,clear=1.;vec3 light=vec3(0.);
 float cs=dot(dir,uSunDir),phase=.62+hg(cs,.72)*1.15+hg(cs,-.2)*.35;
 float lod=clamp(log2(a*.34),0.,2.),far=smoothstep(4.,11.,a),calm=smoothstep(5.,13.,a),fade=smoothstep(22.,7.,a);
 if(fade>0.)for(int i=0;i<STEPS;i++){
  vec3 p=dir*t;float cover=coverAt(p,calm),d=thick(p,cover,lod,far,true);
  if(d>.004){
   float h=(p.y-LOW)/(TOP-LOW),shade=0.,s=.075;
   for(int j=0;j<4;j++){shade+=thick(p+uLight*s,cover,lod+.5,far,j<1)*s;s*=1.9;}
   float beam=max(exp(-shade*8.5),exp(-shade*2.)*.26),powder=1.-exp(-d*7.)*.5;
   vec3 c=uSunCol*beam*powder*phase+mix(uAmbLow,uAmbTop,smoothstep(0.,.85,h))*(.62+.38*exp(-d*1.4));
   float stop=exp(-d*dt*13.);
   light+=clear*(1.-stop)*c;clear*=stop;
   if(clear<.02)break;
  }
  t+=dt;
 }
 light*=fade*mix(1.,.34,uDark);
 light=light/(1.+light*.22);
 vec4 now=vec4(light*1.10,(1.-clear)*fade);
 // the picture before, moved along with the wind
 vec2 back=vec2((at.x-uMoved+uPad)/(1.+uPad),1.-v.y);
 float keep=uKeep*step(0.,back.x)*step(back.x,1.);
 o=mix(now,texture(uBefore,back),keep);
}`;

export const SCENE=`#version 300 es
precision highp float;precision highp sampler3D;in vec2 v;out vec4 o;
uniform sampler2D uPhoto,uMask,uCloudA,uCloudB;uniform sampler3D uNoise;
uniform vec4 uView;uniform vec2 uDrift,uSunPos;uniform float uTime,uBlend,uPx,uPad;
uniform float uCover,uDark,uGrey,uSun,uMoon,uStars,uRain,uFog,uWhite,uShade,uSat,uBright,uHaze,uGust,uNight,uMoonPhase,uFlash;
uniform vec2 uFlashPos;uniform vec3 uGlow,uFogCol,uGreyTop,uGreyLow;
const float ASPECT=2.3339;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
float fbm(vec3 p){return texture(uNoise,p).r*.6+texture(uNoise,p*2.3+.31).r*.28+texture(uNoise,p*5.1+.67).r*.12;}
/** Smooth (cubic) enlargement: plain enlargement would show the small picture's pixels as squares. */
vec4 sheet(sampler2D s,vec2 p){
 vec2 n=vec2(textureSize(s,0));p=p*n-.5;vec2 f=fract(p);p-=f;
 vec2 a=1.-f,w0=a*a*a/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3;
 vec2 g0=w0+w1,g1=w2+w3,h0=(p-.5+w1/g0)/n,h1=(p+1.5+w3/g1)/n;
 return mix(mix(texture(s,h1),texture(s,vec2(h0.x,h1.y)),g0.x),mix(texture(s,vec2(h1.x,h0.y)),texture(s,h0),g0.x),g0.y);}
vec2 onSheet(vec2 p,float moved){return vec2((p.x-moved+uPad)/(1.+uPad),1.-p.y);}
vec4 clouds(vec2 p){return mix(sheet(uCloudA,onSheet(p,uDrift.x)),sheet(uCloudB,onSheet(p,uDrift.y)),uBlend);}

vec3 stars(vec2 uv){
 vec3 sum=vec3(0.);
 for(int i=0;i<2;i++){
  float n=i==0?52.:26.;vec2 g=vec2(uv.x*ASPECT,uv.y)*n,c=floor(g);float r=hash(c+float(i)*17.);
  if(r>.83){vec2 at=.25+.5*vec2(hash(c+3.1),hash(c+7.7));float d=length(g-c-at)/n/uPx;
   float size=mix(.45,1.15,pow(hash(c+1.7),6.)),twinkle=.62+.38*sin(uTime*(1.2+3.*hash(c+9.))+r*90.);
   sum+=mix(vec3(.72,.82,1.),vec3(1.,.9,.76),hash(c+5.))*exp(-d*d/(size*size))*twinkle*(.35+.65*hash(c+2.));}
 }
 return sum*smoothstep(.80,.35,uv.y);
}
/** The moon as it looks tonight: lit part from the real lunar phase, with its dark seas. */
vec4 moon(vec2 d,float r){
 float l=length(d);vec2 q=d/r;float disc=1.-smoothstep(r-uPx*1.2,r+uPx*.4,l);
 float z=sqrt(max(0.,1.-dot(q,q)));vec3 n=vec3(q.x,-q.y,z);
 float a=uMoonPhase*6.2831853;vec3 sun=vec3(sin(a),.12,-cos(a));
 float lit=smoothstep(-.06,.22,dot(n,normalize(sun)));
 float seas=smoothstep(.44,.60,fbm(vec3(q*.13+.4,.2)));
 vec3 c=mix(vec3(.96,.93,.86),vec3(.52,.53,.57),seas*.85)*(.70+.30*z);
 return vec4(c*(lit+.035),disc);
}
void main(){
 vec2 uv=uView.xy+v*uView.zw;
 // the trees on the left sway with the wind, sky mask included
 float leaf=(1.-smoothstep(.43,.52,uv.x))*smoothstep(.72,.84,uv.y);
 vec2 sway=(texture(uNoise,vec3(uv.x*1.3-uTime*.05,uv.y*.7,uTime*.045)).rg-.5)*vec2(.0055,.0022)*uGust*leaf;
 vec3 photo=texture(uPhoto,uv+sway).rgb;float sky=texture(uMask,uv+sway).a;

 // ---- sky ----
 vec2 toSun=vec2((uv.x-uSunPos.x)*ASPECT,uv.y-uSunPos.y);float far=length(toSun);
 vec4 cloud=clouds(v);
 vec3 s=mix(photo,mix(uGreyTop,uGreyLow,smoothstep(0.,.85,uv.y)),uGrey);
 if(uStars>0.)s+=stars(uv)*uStars*(1.-cloud.a);
 float open=1.-cloud.a*.82;
 if(uMoon>0.){
  vec4 m=moon(toSun,.052);float full=.5-.5*cos(uMoonPhase*6.2831853);
  s=mix(s,m.rgb,m.a*uMoon);
  s+=vec3(.55,.64,.88)*uMoon*(.12+.88*full)*(exp(-far*13.)*.42+exp(-far*3.6)*.15);
 }
 if(uSun>0.){
  float turn=atan(toSun.y,toSun.x);
  float rays=texture(uNoise,vec3(cos(turn)*.42,sin(turn)*.42,uTime*.012)).r*texture(uNoise,vec3(cos(turn)*.95+.3,sin(turn)*.95,.5-uTime*.017)).g;
  float body=exp(-pow(far/.040,2.)*1.4)*1.7+.0085/(far*far+.0085)*.60;
  s+=uGlow*uSun*open*(body*.62+exp(-far*3.1)*.30+smoothstep(.10,.62,rays)*exp(-far*3.2)*.20*smoothstep(.02,.12,far));
 }
 s=s*(1.-cloud.a)+cloud.rgb;
 if(uSun>0.){
  // shafts of light between the clouds
  vec2 stepTo=(uSunPos-uv)/uView.zw*.105;float shaft=0.;vec2 p=v+stepTo*hash(gl_FragCoord.xy);
  for(int i=0;i<8;i++){shaft+=1.-texture(uCloudB,onSheet(clamp(p,0.,1.),uDrift.y)).a;p+=stepTo;}
  s+=uGlow*uSun*pow(shaft/8.,2.2)*exp(-far*2.4)*.20*smoothstep(0.,.25,uCover);
 }

 // ---- Hagia Sophia and the trees ----
 vec3 b=photo;float l=lum(b);
 b=mix(vec3(l),b,uSat);
 b=mix(b,vec3(.6*l+.10),uGrey*.18*(1.-uNight));
 b*=uBright;
 if(uShade>0.){float sh=smoothstep(.44,.60,fbm(vec3(uv.x*.16-uTime*.0075,uv.y*.05,.2+uTime*.002)));b*=1.-sh*uShade;}
 if(uSun>0.)b+=uGlow*uSun*exp(-far*3.4)*.085;
 if(uWhite>0.){
  // snow lies on what faces the sky: roofs, domes and the tops of the trees
  float above=0.;for(int i=1;i<5;i++)above+=texture(uMask,uv+sway-vec2(0.,float(i)*.0072)).a;
  float upper=lum(texture(uPhoto,uv+sway-vec2(0.,.0085)).rgb),lower=lum(texture(uPhoto,uv+sway+vec2(0.,.0085)).rgb);
  float dust=texture(uNoise,vec3(uv.x*5.,uv.y*3.,.3)).b;
  float trees=smoothstep(.70,.80,uv.y);
  float cover=max(smoothstep(.2,3.2,above+dust-.4),smoothstep(.0,.16,(l-lower)*mix(1.,1.6,uNight)+(l-.34)*.35*(1.-uNight)*trees)*mix(.30,.72,trees)*smoothstep(.25,.6,dust+.12));
  vec3 snow=mix(vec3(.90,.93,.98)*uBright*1.02,vec3(.34,.37,.46)+photo*.95,uNight);
  b=mix(b,snow,cover*uWhite*(1.-smoothstep(.0,1.,upper-l)*.4));
 }
 if(uRain>0.){
  // spray above the roofs where the rain hits them, and wet shine
  float rim=0.;for(int i=1;i<5;i++)rim+=texture(uMask,uv-vec2(0.,float(i)*.0068)).a*.25;
  float spray=.55+.45*texture(uNoise,vec3(uv.x*2.7,uv.y*1.5-uTime*.05,uTime*.42)).g;
  b+=rim*spray*uRain*mix(vec3(.20,.22,.25),vec3(.13,.13,.16),uNight);
 }
 vec3 c=mix(b,s,sky);

 // ---- air ----
 if(uRain>0.){
  // sheets of rain blown across the square
  float sheet=texture(uNoise,vec3(uv.x*.42+uv.y*.14-uTime*.075,uv.y*.09,uTime*.021)).r*.65+texture(uNoise,vec3(uv.x*1.1+uv.y*.35-uTime*.16,uv.y*.16,.4)).r*.35;
  float veil=smoothstep(.40,.74,sheet)*(.30+.70*uv.y)*uRain;
  c=mix(c,mix(uGreyLow*1.12,uFogCol*.62,uNight*.5),veil*.40+uHaze*.16*uv.y);
 }else c=mix(c,uFogCol,uHaze*.16*uv.y);
 if(uFog>0.){
  float t=uTime;
  float back=fbm(vec3(uv.x*.34-t*.0085,uv.y*.55,t*.007)),mid=fbm(vec3(uv.x*.46+t*.0125,uv.y*.72+.3,.4+t*.009)),front=fbm(vec3(uv.x*.62-t*.021,uv.y*.95+.6,.7+t*.012));
  float height=smoothstep(.12,.98,uv.y);
  float f1=smoothstep(.42,.64,back+height*.17-.05)*(.35+.65*height);
  float f2=smoothstep(.47,.64,mid+height*.20-.12)*(.15+.85*height);
  float f3=smoothstep(.52,.68,front+height*.17-.10)*height;
  vec3 lit=uFogCol*(1.+.10*(1.-uv.y));
  c=mix(c,lit*.90,clamp(f1*.66*uFog*mix(.70,1.,sky)+.12*uFog,0.,.94));
  c=mix(c,lit*.97,f2*.60*uFog);
  c=mix(c,lit*1.08,f3*.62*uFog);
 }
 if(uWhite>0.||uGrey>0.)c+=(uGreyLow-c)*uWhite*.10*uv.y*(1.-uNight*.6);

 // lightning lights the clouds from inside and the domes from above
 if(uFlash>0.){
  float d=length(vec2((uv.x-uFlashPos.x)*ASPECT*.8,uv.y-uFlashPos.y));
  c+=vec3(.72,.76,1.)*uFlash*(sky*cloud.a*(.14+.62*exp(-d*3.0))*(.5+lum(cloud.rgb)*1.1)*(.55+.9*texture(uNoise,vec3(uv*vec2(.9,.6),uTime*.02)).r)+(1.-sky)*(.05+l*.62)*exp(-d*1.1));
 }
 c+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)/255.;
 o=vec4(clamp(c,0.,1.),1.);
}`;

const DROP_HEAD=`#version 300 es
precision highp float;precision highp sampler2D;
uniform vec2 uSize;uniform float uTime,uAmount,uWind,uUnit;uniform vec4 uView;uniform sampler2D uSkyline;
vec4 h4(float n){vec4 p=fract(vec4(n)*vec4(.1031,.1030,.0973,.1099));p+=dot(p,p.wzxy+33.33);return fract((p.xxyz+p.yzzw)*p.zywx);}
const vec2 Q[6]=vec2[6](vec2(-1,0),vec2(1,0),vec2(-1,1),vec2(-1,1),vec2(1,0),vec2(1,1));
vec4 place(vec2 px){return vec4(px.x/uSize.x*2.-1.,1.-px.y/uSize.y*2.,0.,1.);}
/** x, y of the landing point; far drops land on the roofs and trees, near ones in front of them */
vec2 landing(float id,float turn,float z){
 vec4 r=h4(id*1.37+turn*7.13);
 // drops fall at an angle, so some have to land beyond the right edge: otherwise the top right corner stays dry
 float x=r.x*(1.06+uWind*uSize.y/uSize.x)-.03;
 float roof=(texture(uSkyline,vec2(uView.x+x*uView.z,.5)).r*1.-uView.y)/uView.w;
 float y=z<.55?roof+r.y*r.y*.16:mix(.90,1.04,r.y);
 return vec2(x*uSize.x,y*uSize.y);
}
struct Fall{float z,life,p,turn,len;vec2 end,dir;};
Fall fall(float id){
 vec4 r=h4(id+.5);Fall f;f.z=r.x;f.len=mix(9.,34.,f.z*f.z)*uUnit;
 float speed=mix(330.,820.,f.z)*uUnit*(.9+.2*r.y);f.life=uSize.y*1.15/speed+.24;
 float k=uTime/f.life+r.z;f.turn=floor(k);f.p=fract(k)*f.life;// seconds since this drop started
 f.end=landing(id,f.turn,f.z);f.dir=normalize(vec2(uWind,1.));
 f.p=(f.p-(f.life-.24))*speed;// distance to the landing point: negative while falling
 return f;
}`;

export const RAIN_VS=DROP_HEAD+`
out vec2 q;out float a;
void main(){
 float id=float(gl_InstanceID);Fall f=fall(id);vec2 c=Q[gl_VertexID];
 vec2 head=f.end+f.dir*min(f.p,0.);float len=f.p>0.?max(0.,f.len-f.p):f.len;
 float wide=mix(.34,.74,f.z*f.z)*uUnit;
 vec2 side=vec2(f.dir.y,-f.dir.x);
 gl_Position=place(head-f.dir*len*c.y+side*c.x*wide);
 q=vec2(c.x,c.y);a=len<=0.?0.:mix(.17,.40,f.z)*uAmount*smoothstep(-.02,.10,(head.y-f.dir.y*len*c.y)/uSize.y+.12);
}`;
export const RAIN_FS=`#version 300 es
precision mediump float;in vec2 q;in float a;out vec4 o;uniform vec3 uTone;
void main(){float k=a*(1.-q.x*q.x)*pow(1.-q.y,1.4)*smoothstep(0.,.05,q.y+.03);o=vec4(uTone*k,k);}`;

/** Splash: a small ring and a few beads thrown up where a drop has landed. */
export const SPLASH_VS=DROP_HEAD+`
out vec2 q;out float t;out float a;out float seed;
void main(){
 float id=float(gl_InstanceID);Fall f=fall(id);vec2 c=Q[gl_VertexID];
 float speed=mix(330.,820.,f.z)*uUnit;t=f.p>0.?clamp(f.p/speed/.24,0.,1.):-1.;
 float r=mix(1.5,4.6,f.z)*uUnit;
 gl_Position=t<0.?vec4(2.):place(f.end+vec2(c.x,c.y*2.-1.45)*r);
 q=vec2(c.x,c.y*2.-1.45);a=mix(.16,.50,f.z)*uAmount;seed=h4(id*3.1+f.turn).x;
}`;
export const SPLASH_FS=`#version 300 es
precision mediump float;in vec2 q;in float t,a,seed;out vec4 o;uniform vec3 uTone;
void main(){
 float ring=length(q*vec2(1.,3.2)),r=.15+.72*t;
 float k=smoothstep(.16,.0,abs(ring-r))*(1.-t)*.75;
 for(int i=0;i<4;i++){float s=fract(seed*7.3+float(i)*.37),d=(s-.5)*1.7;
  vec2 p=vec2(d*t*1.15,-(1.1+s)*t*(1.-t)*2.3);k+=smoothstep(.15,.03,length(q-p))*(1.-t*t);}
 k*=a;o=vec4(uTone*k,k);
}`;

export const SNOW_VS=DROP_HEAD+`
out vec2 q;out float a;out float soft;
void main(){
 float id=float(gl_InstanceID);vec4 r=h4(id+.25),r2=h4(id*2.7+4.);vec2 c=Q[gl_VertexID];c.y=c.y*2.-1.;
 float z=pow(r.x,2.2),near=step(.95,r.x);// a few flakes float right in front of the lens
 float size=mix(mix(.70,2.7,z),mix(4.5,8.,r2.w),near)*uUnit;
 float speed=mix(mix(13.,40.,z),62.,near)*(.8+.4*r.y)*uUnit,life=(uSize.y+size*4.)/speed;
 float k=uTime/life+r.z,turn=floor(k),p=fract(k);
 float x=h4(id*1.9+turn*5.3).x*(uSize.x+uSize.y*.6)-uSize.y*.5;
 float swing=sin(uTime*(.5+r2.x)+r2.y*6.28)*mix(4.,11.,z)+sin(uTime*(1.3+r2.z)+r.w*6.28)*2.2;
 vec2 at=vec2(x+(p*uSize.y*uWind*(.7+.6*r.y))+swing*uUnit,p*(uSize.y+size*4.)-size*2.);
 gl_Position=place(at+c*size);q=c;soft=mix(mix(.95,.78,z),1.,near);a=mix(mix(.62,1.,z),.24,near)*uAmount*smoothstep(0.,.04,p);
}`;
export const SNOW_FS=`#version 300 es
precision mediump float;in vec2 q;in float a,soft;out vec4 o;uniform vec3 uTone;
void main(){float k=a*smoothstep(1.,1.-soft,length(q));o=vec4(uTone*k,k);}`;

export const BOLT_VS=`#version 300 es
precision highp float;uniform vec4 uSeg[64];uniform vec2 uSize;uniform vec4 uView;uniform float uWide;uniform float uFirst;out vec2 uv;out vec2 px;flat out vec4 seg;
const vec2 Q[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(-1,1),vec2(1,-1),vec2(1,1));
void main(){vec4 s=uSeg[gl_InstanceID+int(uFirst)];vec2 a=(s.xy-uView.xy)/uView.zw*uSize,b=(s.zw-uView.xy)/uView.zw*uSize;
 vec2 d=normalize(b-a+1e-4),n=vec2(-d.y,d.x),c=Q[gl_VertexID];float r=uWide*13.;
 px=mix(a,b,c.y*.5+.5)+d*c.y*r+n*c.x*r;seg=vec4(a,b);uv=uView.xy+px/uSize*uView.zw;
 gl_Position=vec4(px.x/uSize.x*2.-1.,1.-px.y/uSize.y*2.,0.,1.);}`;
export const BOLT_FS=`#version 300 es
precision highp float;in vec2 uv,px;flat in vec4 seg;out vec4 o;uniform sampler2D uMask;uniform float uWide,uLight;
void main(){vec2 ab=seg.zw-seg.xy;float t=clamp(dot(px-seg.xy,ab)/dot(ab,ab),0.,1.),d=length(px-seg.xy-ab*t)/uWide;
 float core=smoothstep(1.15,.35,d),glow=exp(-d*.62)*.55+exp(-d*.24)*.16;
 float k=uLight*texture(uMask,uv).a*smoothstep(-.02,.20,uv.y)*smoothstep(13.,9.,d);
 o=vec4((vec3(1.)*core+vec3(.66,.62,1.)*glow)*k,0.);}`;
