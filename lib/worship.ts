import type {Lang,Venue} from './model';

/** Places of worship come from the curated City Guide guide (lib/worship-data), not from partner listings. */
export type WorshipKind='mosque'|'church'|'synagogue';
export type WorshipGroup='imperial'|'converted'|'bosphorus'|'modern'|'greek'|'orthodox'|'armenian'|'catholic'|'syriac'|'protestant'|'synagogue';
export type WorshipEntry='free'|'booking'|'ticket'|'outside'|'limited';
export type WorshipTextLang='tr'|'ru'|'en';
type WorshipText={name:string;district?:string;rite?:string;status?:string;year?:string;architect?:string;history:string;community:string;tips:string};
type WorshipStructure={id:string;kind:WorshipKind;group:WorshipGroup;entry:WorshipEntry;nameTr:string;district:string;passport?:boolean;seasonal?:boolean;daily?:boolean;routes?:string[]};
type StructureFile={places:WorshipStructure[];routes:{id:string;minutes:number;stops:string[]}[]};
type TextFile={places:Record<string,WorshipText>;routes:Record<string,string>};

export type WorshipRoute={id:string;minutes:number;stops:string[];name:string};
export type WorshipInfo={
 kind:WorshipKind;group:WorshipGroup;entry:WorshipEntry;passport:boolean;seasonal:boolean;daily:boolean;
 nameTr:string;districtTr:string;textLang:WorshipTextLang;
 rite?:string;status?:string;year?:string;architect?:string;
 history:string;community:string;tips:string;routes:string[];
 /** True when the place also has its anchor row in cg_venues (favourites work). */
 stored?:boolean;
};
export type WorshipCatalog={lang:Lang;venues:Venue[];routes:WorshipRoute[]};

const texts:Record<WorshipTextLang,()=>Promise<{default:unknown}>>={
 tr:()=>import('./worship-data/tr.json'),
 ru:()=>import('./worship-data/ru.json'),
 en:()=>import('./worship-data/en.json'),
};

/** Turkish and Russian come from the source guide; every other language reads the English edition for now. */
export function worshipTextLang(lang:Lang):WorshipTextLang{return lang==='tr'||lang==='ru'?lang:'en'}

/** Ticketed museum sections exist in a few converted mosques; everything else is open for worship. */
const museumSections=new Set(['w-ayasofya-i-kebir-cami-i-serifi','w-kariye-camii','w-fethiye-camii']);
export function worshipStatusKey(v:Pick<Venue,'id'>){return museumSections.has(v.id)?'active_museum':'active'}

export function worshipTypeKey(info:Pick<WorshipInfo,'kind'|'group'>){
 if(info.kind==='mosque')return 'type_mosque';
 if(info.kind==='synagogue')return 'type_synagogue';
 return 'type_'+info.group;
}

function mapsQuery(info:Pick<WorshipInfo,'nameTr'|'districtTr'>){
 const name=info.nameTr.replace(/\s*\([^)]*\)\s*/g,' ').split(' / ')[0].trim();
 return [name,info.districtTr.replaceAll(' / ',', '),'İstanbul'].filter(Boolean).join(', ');
}
export function worshipDirectionsUrl(info:Pick<WorshipInfo,'nameTr'|'districtTr'>){
 return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(mapsQuery(info));
}
export function worshipMapUrl(info:Pick<WorshipInfo,'nameTr'|'districtTr'>){
 return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(mapsQuery(info));
}

/** Interleave mosques, churches and synagogues so the list opens with the best-known place of each faith. */
function interleave(items:WorshipStructure[]){
 const queues=(['mosque','church','synagogue'] as WorshipKind[]).map(kind=>items.filter(item=>item.kind===kind));
 const out:WorshipStructure[]=[];
 while(queues.some(q=>q.length))for(const q of queues){const next=q.shift();if(next)out.push(next)}
 return out;
}

export async function loadWorship(lang:Lang):Promise<WorshipCatalog>{
 const textLang=worshipTextLang(lang);
 const [structureModule,textModule]=await Promise.all([import('./worship-data/places.json'),texts[textLang]()]);
 const structure=structureModule.default as unknown as StructureFile;
 const text=textModule.default as unknown as TextFile;
 const venues=interleave(structure.places).flatMap(place=>{
  const t=text.places[place.id];
  if(!t)return [];
  const summary=[place.nameTr,t.name,t.history].join(' · ');
  const info:WorshipInfo={
   kind:place.kind,group:place.group,entry:place.entry,passport:!!place.passport,seasonal:!!place.seasonal,daily:!!place.daily,
   nameTr:place.nameTr,districtTr:place.district,textLang,
   rite:t.rite,status:t.status,year:t.year,architect:t.architect,
   history:t.history,community:t.community,tips:t.tips,routes:place.routes||[],
  };
  const venue:Venue={
   id:place.id,name:t.name,category:'pray',subcategory:place.kind,city:'İstanbul',district:t.district||place.district,
   address:(t.district||place.district)+', İstanbul',lat:0,lng:0,
   description:{tr:summary,ru:summary,en:summary,[lang]:summary},
   image:'/images/worship/'+place.kind+'.svg',gallery:[],phone:'',website:'',open:'',close:'',
   price:0,currency:'TRY',bookingType:'none',capacity:0,alcohol:false,status:'published',isDemo:false,
   ownerId:'city-guide',updatedAt:'2026-12-13T00:00:00.000Z',version:1,discount:0,services:[],worship:info,
  };
  return [venue];
 });
 const routes=structure.routes.map(route=>({...route,name:text.routes[route.id]||route.id}));
 return {lang,venues,routes};
}

/** Real coordinates are not imported yet; such places stay out of map views. */
export function hasCoordinates(v:Pick<Venue,'lat'|'lng'>){return !!(v.lat||v.lng)}

/** Official sites found for visit requests (Türk Yahudi Toplumu) and the Jewish Museum of Turkey next to Neve Shalom. */
export const JEWISH_COMMUNITY_SITE='https://www.turkyahudileri.com/';
export const JEWISH_MUSEUM_SITE='https://www.muze500.com/';
export function worshipLinks(v:Pick<Venue,'id'|'worship'|'website'>){
 const info=v.worship;
 const links:{key:string;href:string}[]=[];
 if(v.website)links.push({key:'website',href:v.website});
 if(info?.kind==='synagogue'&&info.entry==='booking')links.push({key:'community_site',href:JEWISH_COMMUNITY_SITE});
 if(v.id==='w-neve-salom-sinagogu')links.push({key:'museum_site',href:JEWISH_MUSEUM_SITE});
 return links;
}

/** First sentence of a text; ignores Turkish ordinals such as "15. yüzyıl" and Russian "XV в.". */
export function leadSentence(text:string){
 const match=/^(.+?[^\d\s][.!?。])\s+(?=[A-ZÇĞİÖŞÜА-ЯЁ0-9"«“(])/u.exec(text);
 return match?match[1]:text;
}
