import type {Category,Lang,Venue} from './model';
import {loadWorship,worshipTextLang,type WorshipRoute,type WorshipTextLang} from './worship';

/**
 * Curated City Guide places (history, museums, nature, shopping, nearby help) live in lib/guide-data,
 * next to the worship guide in lib/worship-data. Their rich texts are static and multilingual; each place
 * also has a small "anchor" row in cg_venues (see lib/guide-anchors.ts) so favourites work and admins can
 * add photos, coordinates, phone or website. The client merges both.
 */
export type GuideEntry='free'|'ticket';
type GuideStructure={id:string;category:Category;subcategory:string;district:string;nameTr:string;address?:string;status?:Venue['status'];entry?:GuideEntry;phone?:string;website?:string;lat?:number;lng?:number;gallery?:string[];locatedInsideId?:string;relatedPlaceIds?:string[]};
export type GuideFact={label:string;value:string;relatedPlaceId?:string};
type GuideText={name:string;about:string;tip:string;facts?:GuideFact[]};
export type GuideInfo={nameTr:string;districtTr:string;address?:string;textLang:WorshipTextLang;about:string;tip:string;facts?:GuideFact[];entry?:GuideEntry;phone?:string;website?:string;locatedInsideId?:string;relatedPlaceIds?:string[];stored?:boolean};
export type CuratedCatalog={lang:Lang;venues:Venue[];routes:WorshipRoute[]};

const texts:Record<WorshipTextLang,()=>Promise<{default:unknown}>>={
 tr:()=>import('./guide-data/tr.json'),
 ru:()=>import('./guide-data/ru.json'),
 en:()=>import('./guide-data/en.json'),
};
/** Categories whose content now comes from the curated guide; demo cards there are hidden. */
export const curatedCategories=new Set<string>(['pray','history','museum','nature','shopping','emergency']);

export async function loadGuidePlaces(lang:Lang):Promise<Venue[]>{
 const textLang=worshipTextLang(lang);
 const [structureModule,textModule]=await Promise.all([import('./guide-data/places.json'),texts[textLang]()]);
 const places=(structureModule.default as unknown as {places:GuideStructure[]}).places;
 const text=(textModule.default as unknown as {places:Record<string,GuideText>}).places;
 return places.flatMap(place=>{
  const t=text[place.id];
  if(!t)return [];
  const summary=[place.nameTr,t.name,t.about].join(' · ');
  const info:GuideInfo={nameTr:place.nameTr,districtTr:place.district,address:place.address,textLang,about:t.about,tip:t.tip,facts:t.facts||[],entry:place.entry,phone:place.phone,website:place.website,locatedInsideId:place.locatedInsideId,relatedPlaceIds:place.relatedPlaceIds};
  const venue:Venue={
   id:place.id,name:t.name,category:place.category,subcategory:place.subcategory,city:'İstanbul',district:place.district,
   address:place.address||place.district+', İstanbul',lat:place.lat||0,lng:place.lng||0,description:{tr:summary,ru:summary,en:summary,[lang]:summary},
   image:place.gallery?.[0]||'/images/categories/'+place.category+'.webp',gallery:place.gallery||[],phone:place.phone||'',website:place.website||'',open:'',close:'',
   price:0,currency:'TRY',bookingType:'none',capacity:0,alcohol:false,status:place.status||'published',isDemo:false,
   ownerId:'city-guide',updatedAt:'2026-12-13T00:00:00.000Z',version:1,discount:0,services:[],place:info,
  };
  return [venue];
 });
}

export async function loadCurated(lang:Lang):Promise<CuratedCatalog>{
 const [worship,guide]=await Promise.all([loadWorship(lang),loadGuidePlaces(lang)]);
 return {lang,routes:worship.routes,venues:[...worship.venues,...guide]};
}

const placeholder=(image:string)=>!image||image.startsWith('/images/worship/')||image.startsWith('/images/categories/');

/**
 * Curated texts win; the stored anchor row adds what staff edited (photos, coordinates, branches, phone,
 * website) and tells the UI that the place can be saved to favourites.
 */
/** The anchor rows' generated label ("Cami · City Guide rehberi"); anything else in the description is an admin's own text. */
export const anchorLabel=/City Guide (rehberi|guide)$|путеводитель City Guide$/;
function adminText(row:Venue,lang:Lang){
 const text=(row.description?.[lang]||'').trim();
 return text&&!anchorLabel.test(text)?text:'';
}
export function mergeCurated(stored:Venue[],curated:Venue[],options:{hidden?:string[];lang?:Lang}={}):Venue[]{
 const byId=new Map(stored.map(v=>[v.id,v]));
 const hidden=new Set(options.hidden||[]);
 const merged=curated.filter(v=>!hidden.has(v.id)).map(v=>{
  const row=byId.get(v.id);
  if(!row)return v;
  const photos=!placeholder(row.image);
  const located=!!(row.lat||row.lng);
  // Admin corrections: a new name or district, and a text of their own in the reader's language.
  const nameTr=v.place?.nameTr||v.worship?.nameTr||'';
  const renamed=!!row.name&&!!nameTr&&row.name!==nameTr;
  const district=row.district&&row.district!==v.district?row.district:'';
  const text=options.lang?adminText(row,options.lang):'';
  return {...v,
   name:renamed?row.name:v.name,district:district||v.district,address:district?district+', '+v.city:v.address,status:row.status,
   image:photos?row.image:v.image,gallery:photos?row.gallery:v.gallery,
   lat:located?row.lat:v.lat,lng:located?row.lng:v.lng,locations:located?row.locations:undefined,
   phone:row.phone||v.phone,website:row.website||v.website,version:row.version,
   source:row.source,checkedAt:row.checkedAt,updatedAt:row.updatedAt||v.updatedAt,
   worship:v.worship?{...v.worship,stored:true,...(renamed?{nameTr:row.name}:{}),...(district?{districtTr:district}:{}),...(text?{history:text}:{})}:undefined,
   place:v.place?{...v.place,stored:true,phone:row.phone||v.place.phone,website:row.website||v.place.website,
    ...(renamed?{nameTr:row.name}:{}),...(district?{districtTr:district}:{}),...(text?{about:text}:{})}:undefined};
 });
 const curatedIds=new Set(curated.map(v=>v.id));
 const rest=stored.filter(v=>!curatedIds.has(v.id)&&!(v.isDemo&&curatedCategories.has(v.category)));
 return [...rest,...merged];
}
