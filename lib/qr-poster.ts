import {encode} from 'uqr';
import {DRIVER_PHRASE} from './qr-i18n';

/** Pictures made in the browser: the QR poster for a table or a reception, and the card a guest shows to a driver. */
const FONT='Manrope,system-ui,"Noto Sans","Noto Sans Arabic","Noto Sans SC","Noto Sans JP","Noto Sans KR",sans-serif';
const PINK='#C43D76',INK='#1D1B22',MUTED='#57515F',TINT='#FBEEF4';

export function qrMatrix(text:string):boolean[][]{return encode(text,{ecc:'Q',border:0}).data}

type Ctx=CanvasRenderingContext2D;
function canvasOf(width:number,height:number):[HTMLCanvasElement,Ctx]{
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 return [canvas,canvas.getContext('2d')!];
}
function roundRect(c:Ctx,x:number,y:number,w:number,h:number,r:number){c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
/** Breaks a text into lines that fit; a single long word is cut by letters. */
export function wrapText(measure:(s:string)=>number,text:string,width:number):string[]{
 const lines:string[]=[];
 let line='';
 for(const word of text.split(/\s+/).filter(Boolean)){
  const next=line?line+' '+word:word;
  if(measure(next)<=width){line=next;continue}
  if(line){lines.push(line);line=''}
  let rest=word;
  while(measure(rest)>width&&rest.length>1){
   let n=rest.length-1;
   while(n>1&&measure(rest.slice(0,n))>width)n--;
   lines.push(rest.slice(0,n));rest=rest.slice(n);
  }
  line=rest;
 }
 if(line)lines.push(line);
 return lines;
}
/** Draws a text at the largest size that keeps it within `maxLines`; returns the y below it. */
function block(c:Ctx,text:string,o:{x:number;y:number;width:number;size:number;min:number;weight:number;color:string;maxLines:number;align?:CanvasTextAlign;lead?:number}):number{
 let size=o.size,lines:string[]=[];
 for(;;size-=2){
  c.font=`${o.weight} ${size}px ${FONT}`;
  lines=wrapText(s=>c.measureText(s).width,text,o.width);
  if(lines.length<=o.maxLines||size<=o.min)break;
 }
 c.fillStyle=o.color;c.textAlign=o.align||'center';c.textBaseline='top';
 const lead=size*(o.lead||1.22),x=o.align==='left'?o.x:o.x+o.width/2;
 lines.slice(0,o.maxLines+1).forEach((line,i)=>c.fillText(line,x,o.y+i*lead));
 return o.y+Math.min(lines.length,o.maxLines+1)*lead;
}
function drawQr(c:Ctx,text:string,x:number,y:number,size:number){
 const data=qrMatrix(text),n=data.length,cell=size/n;
 c.fillStyle='#000';
 // Whole pixels per module: a printed code must have sharp, even squares.
 for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(data[r][k]){
  const x0=Math.round(x+k*cell),y0=Math.round(y+r*cell);
  c.fillRect(x0,y0,Math.round(x+(k+1)*cell)-x0,Math.round(y+(r+1)*cell)-y0);
 }
}
async function fonts(sample:string){
 try{await Promise.all([document.fonts.load(`800 60px Manrope`,sample),document.fonts.load(`600 40px Manrope`,sample),document.fonts.load(`400 90px CityGuideScript`,'City Guide')])}catch{/* System fonts are fine too. */}
}
const toBlob=(canvas:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('image')),'image/png'));

export type Poster={kind:'menu'|'hotel';url:string;name:string};
const posterText={
 menu:{head:'Menü · Menu · Меню',lines:['Kamerayla okutun, menü kendi dilinizde açılsın','Scan to open the menu in your language','Наведите камеру: меню откроется на вашем языке','امسح الرمز لفتح القائمة بلغتك']},
 hotel:{head:'Hoş geldiniz · Welcome',lines:['Otelin adresi, şoför kartı ve şehir rehberi','Scan: address card for your taxi, map and city guide','Адрес для такси, карта и гид по городу','العنوان لسائق التاكسي والخريطة ودليل المدينة']}
};
/** A6 at 300 dpi, ready for a print shop or an office printer. */
export async function posterImage(p:Poster):Promise<Blob>{
 const text=posterText[p.kind],W=1240,H=1748,M=110;
 await fonts(text.head+p.name+text.lines.join(''));
 const [canvas,c]=canvasOf(W,H);
 c.fillStyle='#fff';c.fillRect(0,0,W,H);
 c.fillStyle=PINK;c.font=`400 118px CityGuideScript,cursive`;c.textAlign='center';c.textBaseline='top';c.fillText('City Guide',W/2,70);
 let y=block(c,p.name,{x:M,y:214,width:W-2*M,size:76,min:44,weight:800,color:INK,maxLines:2});
 y=block(c,text.head,{x:M,y:y+10,width:W-2*M,size:46,min:30,weight:700,color:MUTED,maxLines:1});
 // The code gets the room that is left above the instructions, with a quiet zone of at least four modules.
 const bottom=H-430,size=Math.min(820,bottom-y-60),x=(W-size)/2,top=y+30+(bottom-y-60-size)/2;
 c.fillStyle=TINT;roundRect(c,x-10,top-10,size+20,size+20,64);
 c.fillStyle='#fff';roundRect(c,x+22,top+22,size-44,size-44,40);
 const inner=size-44,modules=qrMatrix(p.url).length,quiet=Math.ceil(inner*4/(modules+8));
 drawQr(c,p.url,x+22+quiet,top+22+quiet,inner-2*quiet);
 let ty=H-390;
 text.lines.forEach((line,i)=>{ty=block(c,line,{x:M/2,y:ty,width:W-M,size:i<2?42:36,min:26,weight:i===0?800:600,color:i===0?INK:MUTED,maxLines:1})+(i<2?10:8)});
 c.fillStyle=PINK;c.font=`700 34px ${FONT}`;c.textAlign='center';c.fillText('cityguidetr.com',W/2,H-86);
 return toBlob(canvas);
}
/** Large black text on white: readable for a driver at night and without internet. */
export async function driverImage(p:{name:string;address:string;district:string;phone:string}):Promise<Blob>{
 const W=1080,H=1920,M=80;
 const address=[p.address,p.district&&!p.address.toLocaleLowerCase('tr').includes(p.district.toLocaleLowerCase('tr'))?p.district:''].filter(Boolean).join(', ');
 await fonts(DRIVER_PHRASE+p.name+address);
 const [canvas,c]=canvasOf(W,H);
 c.fillStyle='#fff';c.fillRect(0,0,W,H);
 c.fillStyle=PINK;c.fillRect(0,0,W,24);
 let y=block(c,DRIVER_PHRASE,{x:M,y:190,width:W-2*M,size:104,min:60,weight:800,color:INK,maxLines:3,align:'left',lead:1.16});
 c.fillStyle=PINK;c.fillRect(M,y+50,120,10);
 y=block(c,p.name,{x:M,y:y+110,width:W-2*M,size:84,min:48,weight:800,color:INK,maxLines:2,align:'left'});
 y=block(c,address,{x:M,y:y+30,width:W-2*M,size:66,min:42,weight:700,color:INK,maxLines:5,align:'left',lead:1.3});
 if(p.phone)block(c,'Tel: '+p.phone,{x:M,y:y+50,width:W-2*M,size:60,min:40,weight:700,color:MUTED,maxLines:1,align:'left'});
 c.fillStyle=MUTED;c.font=`600 34px ${FONT}`;c.textAlign='left';c.textBaseline='top';c.fillText('cityguidetr.com',M,H-110);
 return toBlob(canvas);
}
export function downloadBlob(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),10000);
}
/** "Çınar Restoran" -> "cinar-restoran" */
export function fileSlug(name:string){
 return name.toLocaleLowerCase('tr').replaceAll('ı','i').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'city-guide';
}
