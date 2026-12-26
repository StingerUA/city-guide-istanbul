/**
 * Small WebGL2 helpers shared by the animated water in the home header (lib/water-gl.ts)
 * and the weather over Hagia Sophia (lib/weather-gl.ts).
 */
export type GL=WebGL2RenderingContext;
export type Uniforms=Record<string,number|readonly number[]>;
export type Program={use:(values?:Uniforms)=>void;sampler:(name:string,unit:number)=>void};

/** Null when the device has no (fast enough) graphics support: the plain photo stays in place then. */
export function openGL(canvas:HTMLCanvasElement):GL|null{
 try{
  return canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:true});
 }catch{return null}
}

/** Three points that cover the whole canvas; `v` runs 0..1 from the top left corner. */
export const FULLSCREEN=`#version 300 es
precision highp float;out vec2 v;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}`;

export function program(gl:GL,vertex:string,fragment:string):Program{
 const p=gl.createProgram()!;
 const shaders=([[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const).map(([type,source])=>{
  const s=gl.createShader(type)!;gl.shaderSource(s,source);gl.compileShader(s);gl.attachShader(p,s);return s;
 });
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost()){
  throw new Error('Shader: '+(shaders.map(s=>gl.getShaderInfoLog(s)).filter(Boolean).join('\n')||gl.getProgramInfoLog(p)));
 }
 shaders.forEach(s=>gl.deleteShader(s));
 const cache=new Map<string,WebGLUniformLocation|null>();
 const at=(name:string)=>{if(!cache.has(name))cache.set(name,gl.getUniformLocation(p,name));return cache.get(name)??null};
 return{
  use(values={}){
   gl.useProgram(p);
   for(const[name,x]of Object.entries(values)){
    const l=at(name);if(!l)continue;
    if(typeof x==='number')gl.uniform1f(l,x);
    else if(x.length===2)gl.uniform2fv(l,x as number[]);
    else if(x.length===3)gl.uniform3fv(l,x as number[]);
    else gl.uniform4fv(l,x as number[]);
   }
  },
  sampler(name,unit){gl.useProgram(p);const l=at(name);if(l)gl.uniform1i(l,unit)},
 };
}

export function bind(gl:GL,unit:number,texture:WebGLTexture|null,target:number=gl.TEXTURE_2D){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,texture)}

export function imageTexture(gl:GL,source:TexImageSource,{mipmaps=false}={}):WebGLTexture{
 const t=gl.createTexture()!;bind(gl,0,t);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,source);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmaps?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
 if(mipmaps)gl.generateMipmap(gl.TEXTURE_2D);
 return t;
}

/** An empty texture to draw into; `fine` asks for 16 bits per colour, so soft gradients have no steps. */
export function target(gl:GL,w:number,h:number,{repeat=false,mipmaps=false,fine=false}={}){
 const texture=gl.createTexture()!,fbo=gl.createFramebuffer()!;bind(gl,0,texture);
 gl.texStorage2D(gl.TEXTURE_2D,mipmaps?Math.floor(Math.log2(Math.max(w,h)))+1:1,fine&&(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'))?gl.RGBA16F:gl.RGBA8,w,h);
 const wrap=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmaps?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 return{texture,fbo,w,h,free(){gl.deleteTexture(texture);gl.deleteFramebuffer(fbo)}};
}
export type Target=ReturnType<typeof target>;

export async function loadImage(url:string){const i=new Image();i.decoding='async';i.src=url;await i.decode();return i}

/** Which part of a photo an `object-fit:cover` box shows: [left, top, width, height] as fractions of the photo. */
export function coverRect(boxW:number,boxH:number,imgW:number,imgH:number,posX:number,posY:number):View{
 const s=Math.max(boxW/imgW,boxH/imgH),w=boxW/(imgW*s),h=boxH/(imgH*s);
 return[(1-w)*posX,(1-h)*posY,w,h];
}

/** Reads `object-position` (percentages) as fractions. */
export function focusOf(el:Element,property:'objectPosition'|'maskPosition'='objectPosition'):[number,number]{
 const[x,y]=(getComputedStyle(el)[property]||'50% 50%').split(' ').map(v=>parseFloat(v)/100);
 return[Number.isFinite(x)?x:.5,Number.isFinite(y)?y:.5];
}

export type View=[number,number,number,number];
/** `draw` returns true once there is something to show. */
export type Scene={resize:(cssW:number,cssH:number,view?:View)=>void;draw:(t:number)=>boolean;lighter:()=>void;dispose:()=>void};

/**
 * Runs `draw(seconds)` once per frame while the element is on screen and the tab is open.
 * Frames above ~90 per second are skipped (the limit stays clear of the jitter of a 60 Hz screen); `slow` is called when the device cannot keep up.
 */
export function playWhileVisible(el:Element,draw:(t:number)=>unknown,slow:()=>void){
 let raf=0,visible=false,last=0,clock=0,sum=0,count=0,strain=0;
 const frame=(now:number)=>{
  raf=requestAnimationFrame(frame);
  const gap=now-last;if(gap<10)return;
  last=now;clock+=Math.min(.05,gap/1000);
  // the first second and a half is skipped (the page is still loading); 30 fps in battery saver is fine
  if(gap<250&&clock>1.5){sum+=gap;if(++count===40){strain=sum/count>42?strain+1:0;if(strain>1){strain=0;slow()}sum=count=0}}
  draw(clock);
 };
 const update=()=>{
  const go=visible&&!document.hidden;
  if(go&&!raf){last=performance.now();sum=count=0;raf=requestAnimationFrame(frame)}
  else if(!go&&raf){cancelAnimationFrame(raf);raf=0}
 };
 const io=new IntersectionObserver(entries=>{visible=entries[entries.length-1].isIntersecting;update()});
 io.observe(el);document.addEventListener('visibilitychange',update);
 return()=>{io.disconnect();document.removeEventListener('visibilitychange',update);cancelAnimationFrame(raf);raf=0};
}

/**
 * Puts a canvas into `host`, runs a scene in it and fades it in over the photo below.
 * If the phone takes the graphics memory back (common after switching apps) the scene is built again.
 * With `still` (reduced motion) one picture is drawn and nothing moves.
 */
export function mountScene<S extends Scene>(host:HTMLElement,{create,layout,still=false}:{create:(canvas:HTMLCanvasElement)=>S|null;layout:(scene:S,canvas:HTMLCanvasElement)=>void;still?:boolean}){
 let stop=()=>{},retries=0,timer=0,ended=false,redraw=()=>{};
 const start=()=>{
  const canvas=document.createElement('canvas');let scene:S|null=null;
  try{scene=create(canvas)}catch(error){console.warn('Animation is off:',error)}
  if(!scene)return;
  const s=scene;host.appendChild(canvas);layout(s,canvas);
  const draw=(t:number)=>{if(s.draw(t))canvas.classList.add('ready')};
  redraw=()=>{for(let i=0;i<12&&!s.draw(8);i++);canvas.classList.add('ready')};
  const ro=new ResizeObserver(()=>{layout(s,canvas);if(still)redraw()});ro.observe(host);
  const pause=still?()=>{}:playWhileVisible(host,draw,()=>s.lighter());
  const lost=(e:Event)=>{e.preventDefault();stop();if(!ended&&retries++<4)timer=window.setTimeout(start,600)};
  canvas.addEventListener('webglcontextlost',lost);
  stop=()=>{stop=()=>{};canvas.removeEventListener('webglcontextlost',lost);pause();ro.disconnect();s.dispose();canvas.remove()};
  if(still)redraw();
 };
 start();
 return{redraw:()=>{if(still)redraw()},stop:()=>{ended=true;window.clearTimeout(timer);stop()}};
}
