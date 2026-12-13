import data from '@/lib/guide-data/photo-credits.json';
import type {Venue} from '@/lib/model';

/** Attribution for curated photos taken from Wikimedia Commons (see scripts/wikimedia-photos). */
export type PhotoCreditEntry={image:string;author:string;license:string;licenseUrl:string;file:string;page:string;wikidata:string};
const credits=(data as unknown as {credits:Record<string,PhotoCreditEntry>}).credits;

export function photoCredit(v:Pick<Venue,'id'|'image'>):PhotoCreditEntry|undefined{
 const c=credits[v.id];
 return c&&c.image===v.image?c:undefined;
}

/** Shown only while the venue still uses the Commons photo; an admin-uploaded photo hides it. */
export function PhotoCredit({v}:{v:Pick<Venue,'id'|'image'>}){
 const c=photoCredit(v);
 if(!c)return null;
 return <p className="photo-credit">
  Fotoğraf: <a href={c.page} target="_blank" rel="noreferrer">{c.author}</a>
  {' · '}{c.licenseUrl?<a href={c.licenseUrl} target="_blank" rel="noreferrer">{c.license}</a>:c.license}
  {' · '}Wikimedia Commons
 </p>;
}
