import data from '@/lib/guide-data/photo-credits.json';
import uploads from '@/lib/guide-data/upload-credits.json';
import type {Venue} from '@/lib/model';

/** Attribution for curated photos and videos taken from Wikimedia Commons
 *  (see scripts/wikimedia-photos.py and scripts/wikimedia-gallery.py). */
export type MediaCreditEntry={author:string;license:string;licenseUrl:string;page:string;/** Cropped or retouched by City Guide; the licences ask to say so. */edited?:boolean;/** Retouched with an AI image tool. */ai?:boolean};
export type VideoEntry=MediaCreditEntry&{src:string;poster:string};
type CreditData={
 credits:Record<string,MediaCreditEntry&{image:string}>;
 images?:Record<string,MediaCreditEntry>;
 videos?:Record<string,VideoEntry>;
};
const file=data as unknown as CreditData;
const byImage:Record<string,MediaCreditEntry>={
 ...Object.fromEntries(Object.values(file.credits).map(c=>[c.image,c])),
 ...(file.images||{}),
 // Commons photos that staff retouched and uploaded in the admin panel, by media URL.
 ...(uploads as Record<string,MediaCreditEntry>),
};

/** Credit for one image URL; undefined for other photos uploaded by staff or partners. */
export function mediaCredit(url:string|undefined):MediaCreditEntry|undefined{
 return url?byImage[url]:undefined;
}

export function videoFor(v:Pick<Venue,'id'>):VideoEntry|undefined{
 return file.videos?.[v.id];
}

function CreditLine({c,label}:{c:MediaCreditEntry;label:string}){
 return <p className="photo-credit">
  {label}: <a href={c.page} target="_blank" rel="noreferrer">{c.author}</a>
  {' · '}{c.licenseUrl?<a href={c.licenseUrl} target="_blank" rel="noreferrer">{c.license}</a>:c.license}
  {' · '}Wikimedia Commons{c.ai?' · yapay zekâ ile düzenlendi':c.edited?' · düzenlendi':''}
 </p>;
}

/** Shown under the photo on screen; nothing for photos that are not from Wikimedia Commons. */
export function MediaCredit({url}:{url:string|undefined}){
 const c=mediaCredit(url);
 return c?<CreditLine c={c} label="Fotoğraf"/>:null;
}

/** Short silent clip from Wikimedia Commons, served from the city-guide-media R2 bucket via /media/. */
export function VenueVideo({v}:{v:Pick<Venue,'id'|'name'>}){
 const video=videoFor(v);
 if(!video)return null;
 return <figure className="venue-video">
  <video src={video.src} poster={video.poster} controls muted playsInline preload="none" aria-label={v.name}/>
  <figcaption><CreditLine c={video} label="Video"/></figcaption>
 </figure>;
}
