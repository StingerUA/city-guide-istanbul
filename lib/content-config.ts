import provinceData from './provinces.json';
import {categories,visibleCategories,searchText,type Category,type Lang} from './model';
import {subcategories as defaultSubcategories,hiddenSubcategories,matchesSubcategory} from './catalog-design';

/**
 * City Guide is organised by city: all 81 provinces of Türkiye are known to the app, and admins decide
 * which ones travellers see (active), which are being prepared (soon) and which are closed (hidden).
 * Categories work the same way: admins switch them on or off, order them and rename them per language.
 * Rows that were never edited fall back to the defaults below, so nothing has to be seeded.
 */
export type Region='marmara'|'ege'|'akdeniz'|'icanadolu'|'karadeniz'|'dogu'|'guneydogu';
export type Province={code:number;slug:string;name:string;region:Region;lat:number;lng:number};
export const provinces=(provinceData as unknown as {provinces:Province[]}).provinces;
export const regions:Region[]=['marmara','ege','akdeniz','icanadolu','karadeniz','dogu','guneydogu'];

export type CityStatus='active'|'soon'|'hidden';
export const cityStatuses:CityStatus[]=['active','soon','hidden'];
export type Texts=Partial<Record<Lang,string>>;
export type CityConfig={slug:string;name:string;code:number;region:Region;status:CityStatus;lat:number;lng:number;image:string;description:Texts;note:string;version:number;updatedAt:string;updatedBy:string};
export type CategoryConfig={key:Category;enabled:boolean;position:number;labels:Texts;image:string;version:number;updatedAt:string;updatedBy:string};
export type SubcategoryConfig={id:string;category:Category;enabled:boolean;position:number;labels:Texts;icon:string;version:number;updatedAt:string;updatedBy:string};

/** Database rows (cg_cities / cg_categories / cg_subcategories). */
export type CityRow={slug:string;status:CityStatus;version:number;payload:{lat?:number;lng?:number;image?:string;description?:Texts;note?:string};updated_at:string;updated_by:string|null};
export type CategoryRow={key:string;enabled:boolean;position:number;version:number;payload:{labels?:Texts;image?:string};updated_at:string;updated_by:string|null};
export type SubcategoryRow={id:string;category:string;enabled:boolean;position:number;version:number;payload:{labels?:Texts;icon?:string};updated_at:string;updated_by:string|null};

const launched=new Set(['istanbul']);
const bySlug=new Map(provinces.map(p=>[p.slug,p]));
const byName=new Map(provinces.map(p=>[searchText(p.name),p]));

/** Finds a province by its Turkish name or slug ("istanbul", "İstanbul", "Istanbul" all match). */
export function provinceOf(name:string|undefined):Province|undefined{
 if(!name)return undefined;
 return byName.get(searchText(name))||bySlug.get(searchText(name).replace(/\s+/g,''));
}
export function provinceBySlug(slug:string){return bySlug.get(slug)}

export function cityConfigs(rows:CityRow[]=[]):CityConfig[]{
 const stored=new Map(rows.map(r=>[r.slug,r]));
 return provinces.map(p=>{
  const r=stored.get(p.slug);
  const lat=Number(r?.payload?.lat),lng=Number(r?.payload?.lng);
  return {slug:p.slug,name:p.name,code:p.code,region:p.region,
   status:r?.status||(launched.has(p.slug)?'active':'soon'),
   lat:Number.isFinite(lat)&&lat?lat:p.lat,lng:Number.isFinite(lng)&&lng?lng:p.lng,
   image:r?.payload?.image||'',description:r?.payload?.description||{},note:r?.payload?.note||'',
   version:r?.version||0,updatedAt:r?.updated_at||'',updatedBy:r?.updated_by||''};
 });
}

export function categoryConfigs(rows:CategoryRow[]=[]):CategoryConfig[]{
 const stored=new Map(rows.map(r=>[r.key,r]));
 return categories.map((key,index)=>{
  const r=stored.get(key);
  return {key,enabled:r?r.enabled:(visibleCategories as readonly string[]).includes(key),position:r?r.position:index,
   labels:r?.payload?.labels||{},image:r?.payload?.image||'',
   version:r?.version||0,updatedAt:r?.updated_at||'',updatedBy:r?.updated_by||''};
 }).sort((a,b)=>a.position-b.position||categories.indexOf(a.key)-categories.indexOf(b.key));
}

/** Enabled categories in the admin's order. */
export function subcategoryConfigs(rows:SubcategoryRow[]=[]):SubcategoryConfig[]{
 const stored=new Map(rows.map(r=>[`${r.category}:${r.id}`,r]));
 return Object.entries(defaultSubcategories).flatMap(([category,items])=>items.map((item,index)=>{
  const key=`${category}:${item.id}`;
  const current=stored.get(key);
  // Preserve old admin visibility when one legacy group is split into several focused groups.
  const legacySources:{key:string;copyDisplay:boolean}[]=
   category==='museum'&&item.id==='palaces-pavilions'
    ?[{key:'museum:national-palaces',copyDisplay:true},{key:'history:national-palaces',copyDisplay:true}]
    :category==='history'&&(item.id==='historical-areas'||item.id==='monuments-fortresses')
     ?[{key:'history:historic',copyDisplay:false}]
     :category==='museum'&&['history-archaeology','art-modern','science-themed'].includes(item.id)
      ?[{key:'museum:museum',copyDisplay:false}]
      :category==='fun'&&(item.id==='hamam'||item.id==='sauna')
       ?[{key:`beauty:${item.id}`,copyDisplay:true}]:[];
  const legacy=legacySources.map(source=>({row:stored.get(source.key),copyDisplay:source.copyDisplay})).find(source=>source.row);
  const source=current||legacy?.row;
  return {id:item.id,category:category as Category,enabled:source?source.enabled:!hiddenSubcategories.has(item.id),
   position:source?source.position:index,
   labels:current?.payload?.labels||(legacy?.copyDisplay?legacy.row?.payload?.labels:{} )||{},
   icon:current?.payload?.icon||(legacy?.copyDisplay?legacy.row?.payload?.icon:'')||'',
   version:current?.version||0,updatedAt:source?.updated_at||'',updatedBy:source?.updated_by||''};
 })).sort((a,b)=>categories.indexOf(a.category)-categories.indexOf(b.category)||a.position-b.position);
}

/** Resolve a stored venue subcategory whether it contains a stable id or a localized display label. */
export function subcategoryEnabled(category:string,value:string,config:readonly SubcategoryConfig[]=[]):boolean{
 const item=(defaultSubcategories[category]||[]).find(candidate=>{
  const stored=config.find(row=>row.category===category&&row.id===candidate.id);
  return matchesSubcategory(value,candidate,stored?.labels);
 });
 if(!item)return true;
 const stored=config.find(row=>row.category===category&&row.id===item.id);
 return stored?.enabled??!hiddenSubcategories.has(item.id);
}

export function enabledCategories(config:CategoryConfig[]|undefined):Category[]{
 return config?.length?config.filter(c=>c.enabled).map(c=>c.key):[...visibleCategories];
}
/**
 * Travellers see places only in active cities. Places in an unknown city stay visible (nothing is hidden by a typo).
 * With a city list (from the server) a city missing from it is not open: travellers receive only the live cities.
 * Without one (before the first load) the built-in default applies.
 */
export function cityOpen(city:string,config:CityConfig[]|undefined){
 const province=provinceOf(city);
 if(!province)return true;
 if(config)return config.find(x=>x.slug===province.slug)?.status==='active';
 return launched.has(province.slug);
}
export function citiesWith(config:CityConfig[]|undefined,statuses:CityStatus[]):CityConfig[]{
 return (config??cityConfigs()).filter(c=>statuses.includes(c.status));
}
export function categoryLabelOverride(config:CategoryConfig[]|undefined,key:string,lang:Lang){
 const c=config?.find(x=>x.key===key);
 return c?.labels?.[lang]?.trim()||'';
}
