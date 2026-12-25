/**
 * Reads a story aloud with the phone's own voice (Web Speech API): free, works offline, and in every language the
 * phone has a voice for. Pausing stops the engine and continues from the start of the same sentence, because
 * speechSynthesis.pause() does nothing on Android.
 */
export type VoiceStatus='idle'|'playing'|'paused'|'ended'|'failed';
export const voiceSupported=()=>typeof window!=='undefined'&&'speechSynthesis'in window&&'SpeechSynthesisUtterance'in window;

const base=(tag:string)=>tag.toLowerCase().replace('_','-').split('-')[0];
/** The best voice for a language: natural and enhanced ones first, joke voices never. */
export function pickVoice<T extends {lang:string;name:string;localService:boolean;default:boolean}>(voices:readonly T[],lang:string):T|null{
 const score=(v:T)=>(/natural|neural|premium|enhanced|siri/i.test(v.name)?4:0)+(/google/i.test(v.name)?2:0)+(v.localService?1:0)+(v.default?1:0);
 return [...voices].filter(v=>base(v.lang)===lang&&!/eloquence|novelty|whisper|bells|organ|zarvox|trinoids/i.test(v.name)).sort((a,b)=>score(b)-score(a))[0]||null;
}
/** Voices load late in some browsers; an empty list after the wait means "unknown", not "none". */
export function loadVoices(wait=2500):Promise<SpeechSynthesisVoice[]>{
 if(!voiceSupported())return Promise.resolve([]);
 const now=speechSynthesis.getVoices();
 if(now.length)return Promise.resolve(now);
 return new Promise(resolve=>{
  const done=()=>{window.clearTimeout(timer);speechSynthesis.removeEventListener?.('voiceschanged',done);resolve(speechSynthesis.getVoices())};
  const timer=window.setTimeout(done,wait);
  speechSynthesis.addEventListener?.('voiceschanged',done);
 });
}
export class WalkVoice{
 private chunks:string[]=[];
 private index=0;
 private turn=0;
 private lang='en';
 private voice:SpeechSynthesisVoice|null=null;
 // Chrome drops an utterance that nothing refers to and then never reports its end.
 private current:SpeechSynthesisUtterance|null=null;
 private guard:number|undefined;
 constructor(private report:(status:VoiceStatus,chunk:number)=>void){}
 load(chunks:string[],lang:string,voice:SpeechSynthesisVoice|null){
  this.halt();this.chunks=chunks;this.index=0;this.lang=lang;this.voice=voice;
  this.report('idle',0);
 }
 play(){
  if(!this.chunks.length)return;
  if(this.index>=this.chunks.length)this.index=0;
  const turn=++this.turn,busy=speechSynthesis.speaking||speechSynthesis.pending;
  this.report('playing',this.index);
  // The first start must happen inside the tap itself (iPhone); after a cancel Chrome needs a moment.
  if(busy){speechSynthesis.cancel();window.setTimeout(()=>this.speak(turn),120)}else this.speak(turn);
 }
 pause(){if(this.chunks.length){this.halt();this.report('paused',this.index)}}
 seek(chunk:number,play:boolean){this.halt();this.index=Math.max(0,Math.min(chunk,this.chunks.length-1));if(play)this.play();else this.report('paused',this.index)}
 stop(){this.halt();this.index=0;this.report('idle',0)}
 private halt(){this.turn++;window.clearTimeout(this.guard);this.current=null;if(voiceSupported())speechSynthesis.cancel()}
 private speak(turn:number){
  if(turn!==this.turn)return;
  window.clearTimeout(this.guard);
  if(this.index>=this.chunks.length){this.current=null;this.report('ended',this.chunks.length-1);return}
  const text=this.chunks[this.index],u=new SpeechSynthesisUtterance(text);
  if(this.voice){u.voice=this.voice;u.lang=this.voice.lang}else u.lang={tr:'tr-TR',ru:'ru-RU',en:'en-GB'}[this.lang]||this.lang;
  u.rate=.95;
  const next=()=>{if(turn!==this.turn)return;this.index++;this.speak(turn)};
  u.onstart=()=>{if(turn===this.turn){window.clearTimeout(this.guard);this.guard=window.setTimeout(next,6000+text.length*160);this.report('playing',this.index)}};
  u.onend=next;
  u.onerror=event=>{if(turn!==this.turn||event.error==='interrupted'||event.error==='canceled')return;this.turn++;window.clearTimeout(this.guard);this.report('failed',this.index)};
  this.current=u;
  speechSynthesis.speak(u);speechSynthesis.resume();
  // Nothing started: the sound is blocked or the voice is not installed.
  this.guard=window.setTimeout(()=>{if(turn===this.turn){this.halt();this.report('failed',this.index)}},8000);
 }
}
