import type {Venue} from './model';
import {worshipTextLang,type WorshipTextLang} from './worship';
import type {Lang} from './model';

/**
 * Audio walks over the five multi-faith routes (components/audio-walk.tsx): what is said at a stop and which
 * stop starts when the walker comes close. The voice is the phone's own (lib/walk-voice.ts), the stories are
 * the guide's texts, prepared for listening.
 */

/**
 * Stops whose card text does not match what a walker sees on the spot. On İcadiye Caddesi the church right next
 * to Bet Yaakov is Aya Yorgi; Aya Panteleimon stands about 200 m further up the street. The 1952 mosque is
 * Kuzguncuk Camii in the yard of the Armenian church; Üryanizade is another, older mosque on the shore.
 */
const spoken:Record<string,Record<WorshipTextLang,{name?:string;text:string}>>={
 'w-kuzguncuk-camii':{
  tr:{name:'Kuzguncuk Camii',text:'Küçük ve aydınlık bir cami. Duvarı, Ermeni Surp Krikor Lusavoriç Kilisesi’ne değer: cami 1952 yılında kilisenin bahçesinde yapıldı. İnşaat için bütün mahallede bağış toplandı. Müslüman komşularla birlikte kilisenin cemaati de para verdi.'},
  ru:{name:'Мечеть Кузгунджук',text:'Небольшая светлая мечеть. Её стена касается армянской церкви Сурб Крикор Лусаворич: мечеть построили в 1952 году прямо во дворе церкви. Деньги собирали всем районом. Вместе с мусульманами пожертвования внесли и прихожане армянской церкви.'},
  en:{name:'Kuzguncuk Mosque',text:'A small, bright mosque. Its wall touches the Armenian church of Surp Krikor Lusavoriç, because the mosque was built in the church’s own yard in 1952. The whole neighbourhood collected money for it. The Armenian congregation gave alongside the Muslim residents.'}},
 'w-kuzguncuk-bet-yaakov-sinagogu':{
  tr:{text:'1878 tarihli sinagog İcadiye Caddesi’nde durur. Hemen yanında Rum Ortodoks Aya Yorgi Kilisesi var: iki ibadet yeri yan yana. Sinagog ağırlıklı olarak Cumartesi sabahları ibadete açılır ve sıcak bir mahalle cemaatine sahiptir.'},
  ru:{text:'Синагога 1878 года стоит на улице Иджадие. Сразу рядом с ней греческая православная церковь Святого Георгия: два храма бок о бок. Службы здесь идут в основном по субботам утром, при синагоге сохраняется тёплая местная община.'},
  en:{text:'The synagogue dates from 1878 and stands on İcadiye Street. Right beside it is the Greek Orthodox church of Saint George: two houses of prayer side by side. It opens mainly on Saturday mornings and has a warm neighbourhood congregation.'}},
 'w-aya-panteleimon-kilisesi':{
  tr:{text:'Haç planlı, kubbeli, zarif bir Rum Ortodoks kilisesi. İcadiye Caddesi’nde, Bet Yaakov Sinagogu’ndan biraz yukarıda yer alır. Avlusunda şifacı Aziz Panteleimon’a adanmış, hâlâ kullanılan bir ayazma, yani kutsal su kaynağı var. Kilise, Kuzguncuk Rum cemaatinin merkezidir.'},
  ru:{text:'Изящный крестово-купольный православный храм. Он стоит на улице Иджадие, чуть выше синагоги Бет-Яаков. Во дворе есть действующий святой источник, посвящённый целителю Пантелеймону. Это центр греческой общины Кузгунджука.'},
  en:{text:'An elegant domed Greek Orthodox church with a cross plan. It stands on İcadiye Street, a little further up from the Bet Yaakov Synagogue. In its courtyard is a holy spring, still in use, dedicated to Saint Panteleimon the healer. The church is the centre of Kuzguncuk’s Greek community.'}},
};
/**
 * Points for stops that have none in the catalogue. Only to start the story at the right place: the mosque
 * stands in the yard of the Armenian church, so it shares that point.
 */
const sharedPoint:Record<string,string>={'w-kuzguncuk-camii':'w-kuzguncuk-surp-krikor-lusavoric-kilisesi'};

/** The mosque card carries photos of Üryanizade on the shore, so this walk opens with the church next door. */
export const walkCover:Record<string,string>={kuzguncuk:'w-kuzguncuk-surp-krikor-lusavoric-kilisesi'};

export type WalkPoint={lat:number;lng:number};
export type WalkStop={id:string;venue:Venue;name:string;point:WalkPoint|null;chunks:string[]};

/** Written signs and abbreviations as a voice should say them. */
export function speakable(text:string,lang:WorshipTextLang):string{
 let s=text;
 if(lang==='tr')s=s.replace(/\bCad\. No:\s*(\d+)/g,'Caddesi, numara $1').replace(/\bII\. (?=\p{Lu})/gu,'İkinci ').replace(/(\d+)–(\d+)\. yüzyıllara/g,'$1. ile $2. yüzyıllara');
 if(lang==='ru')s=s.replace(/\(([^()]*?) Cad\. No:\s*(\d+)\)/g,'($1 Caddesi, дом $2)').replace(/V–XVI вв\./g,'с пятого по шестнадцатый век')
  .replace(/Св\. Евфимии/g,'Святой Евфимии').replace(/Св\. (\S+ю)/g,'Святому $1').replace(/Селима I /g,'Селима Первого ').replace(/Ференц II /g,'Ференц Второй ')
  .replace(/Мехмед II /g,'Мехмед Второй ').replace(/Хамида II(?=[\s,.])/g,'Хамида Второго').replace(/IV Вселенского/g,'Четвёртого Вселенского').replace(/\s*гг\./g,' годов');
 if(lang==='en')s=s.replace(/\bCad\. No:\s*(\d+)/g,'Street, number $1').replace(/\bSts\.? (?=\p{Lu})/gu,'Saints ').replace(/\bSt\.? (?=\p{Lu})/gu,'Saint ').replace(/ II\b/g,' the Second').replace(/ I\b(?= and| ,|,)/g,' the First').replace(/(\d+(?:st|nd|rd|th))–(\d+)/g,'$1 to $2');
 return s.replace(/[«»"“”„]/g,'').replace(/(\d)\/(\d)/g,'$1, $2').replace(/\s*\/\s*/g,', ').replace(/\s+/g,' ').trim();
}
/** Short pieces for the speech engine: long texts stop halfway on some phones, and a piece can be repeated after a pause. */
export function sentences(text:string,lang:WorshipTextLang,max=220):string[]{
 // In Turkish "4. Konsil" is an ordinal, so a number with a dot does not end a sentence there.
 const parts=text.split(lang==='tr'?/(?<=[^\s\d.][.!?…])\s+(?=[\p{Lu}\d(])/u:/(?<=[^\s.][.!?…])\s+(?=[\p{Lu}\d(])/u);
 const out:string[]=[];
 for(const part of parts){
  let rest=part.trim();
  while(rest.length>max){
   const cut=Math.max(rest.lastIndexOf('; ',max),rest.lastIndexOf(': ',max),rest.lastIndexOf(', ',max));
   const at=cut>60?cut+1:rest.lastIndexOf(' ',max)>0?rest.lastIndexOf(' ',max):max;
   out.push(rest.slice(0,at).trim());rest=rest.slice(at).trim();
  }
  if(rest)out.push(rest);
 }
 return out;
}
export function walkStops(stops:string[],venues:Venue[],lang:Lang):WalkStop[]{
 const textLang=worshipTextLang(lang),byId=new Map(venues.map(v=>[v.id,v]));
 const pointOf=(id:string):WalkPoint|null=>{
  const v=byId.get(id);
  if(v&&(v.lat||v.lng))return {lat:v.lat,lng:v.lng};
  return sharedPoint[id]?pointOf(sharedPoint[id]):null;
 };
 return stops.flatMap(id=>{
  const venue=byId.get(id),info=venue?.worship;
  if(!venue||!info)return [];
  const own=spoken[id]?.[textLang],name=own?.name||venue.name;
  return [{id,venue,name,point:pointOf(id),
   // Brackets in a name ("Kanlı Kilise (…)") are for reading, not for listening.
   chunks:[speakable(name.replace(/\s*\([^)]*\)/g,''),textLang)+'.',...(own?[own.text]:[info.history,info.community]).flatMap(text=>sentences(speakable(text,textLang),textLang))].filter(Boolean)}];
 });
}

/** Said right after the tap on "Start": phones allow a voice only after a touch, and the walker hears that it works. */
export function walkIntro(routeName:string,first:string,lang:Lang):string[]{
 const textLang=worshipTextLang(lang);
 const say={tr:[`İlk durak: ${first}.`,'Durağa yaklaşınca anlatmaya başlayacağım.'],ru:[`Первая остановка: ${first}.`,'Когда вы подойдёте ближе, я начну рассказ.'],en:[`First stop: ${first}.`,'I will start the story when you get close.']}[textLang];
 return [routeName+'.',...say].map(s=>speakable(s,textLang));
}

/** Closer than this counts as "at the stop"; phones in narrow streets are often 30–50 m off. */
export const ARRIVAL_M=45;
export function metres(a:WalkPoint,b:WalkPoint):number{
 const r=Math.PI/180,x=(b.lng-a.lng)*r*Math.cos((a.lat+b.lat)/2*r),y=(b.lat-a.lat)*r;
 return Math.sqrt(x*x+y*y)*6371000;
}
/**
 * The stop to start now, or null. Stops that were already heard never start again by themselves. When several are
 * in reach (a mosque and a church that share a wall), the earlier one on the route goes first.
 */
export function arrivedAt(here:WalkPoint&{accuracy?:number},stops:Pick<WalkStop,'id'|'point'>[],heard:ReadonlySet<string>):string|null{
 // A very vague position (a cell tower) would start stories streets away.
 if((here.accuracy||0)>120)return null;
 const reach=Math.min(Math.max(ARRIVAL_M,here.accuracy||0),70);
 return stops.find(s=>s.point&&!heard.has(s.id)&&metres(here,s.point)<=reach)?.id||null;
}
export function walkingUrl(point:WalkPoint){return `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${point.lat},${point.lng}`}
