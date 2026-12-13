import type {Venue} from './model';
import {provinceOf} from './content-config';

/** Where a record's information comes from. Admins set it; partner edits are recorded as the business itself. */
export type SourceKind='partner'|'editorial'|'official'|'wikimedia'|'osm'|'other';
export const sourceKinds:SourceKind[]=['official','editorial','partner','wikimedia','osm','other'];
export type DataSource={kind:SourceKind;name:string;url:string};

export const STALE_DAYS=365;
const placeholder=(image:string)=>!image||image.startsWith('/images/worship/')||image.startsWith('/images/categories/');

/** The stated source, or what we know about records created before sources were tracked. */
export function sourceOf(v:Venue):DataSource&{assumed:boolean}{
 if(v.source?.kind)return {...v.source,url:v.source.url||'',assumed:false};
 if(v.ownerId==='city-guide')return {kind:'editorial',name:v.guide==='worship'||v.category==='pray'?'City Guide · ibadet yerleri veritabanı':'City Guide editörleri',url:'',assumed:true};
 if(v.isDemo)return {kind:'other',name:'Örnek kayıt',url:'',assumed:true};
 return {kind:'partner',name:'',url:v.website||'',assumed:true};
}
/** Date the information was last confirmed (YYYY-MM-DD): explicit check date, otherwise the last save. */
export function checkedOn(v:Venue){return (v.checkedAt||v.updatedAt||'').slice(0,10)}

export type Issue='photo'|'location'|'description'|'contact'|'hours'|'stale'|'city'|'demo';
export const issueKinds:Issue[]=['photo','location','description','contact','hours','stale','city','demo'];
const contactless=new Set(['pray','nature','history']);

export function issuesOf(v:Venue,now=Date.now()):Issue[]{
 const out:Issue[]=[];
 if(placeholder(v.image)&&!(v.gallery||[]).some(g=>!placeholder(g)))out.push('photo');
 if(!v.lat&&!v.lng&&!(v.locations||[]).some(l=>l.lat||l.lng))out.push('location');
 if(v.ownerId!=='city-guide'&&!(v.description?.tr?.trim()||v.description?.en?.trim()))out.push('description');
 if(!contactless.has(v.category)&&!v.phone?.trim()&&!v.website?.trim())out.push('contact');
 if(v.bookingType!=='none'&&(!v.open||!v.close))out.push('hours');
 const checked=Date.parse(checkedOn(v));
 if(!Number.isFinite(checked)||now-checked>STALE_DAYS*86400000)out.push('stale');
 if(!provinceOf(v.city))out.push('city');
 if(v.isDemo)out.push('demo');
 return out;
}
