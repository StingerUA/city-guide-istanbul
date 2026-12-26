import {z} from 'zod';
import type {BannerText} from './banners';
import {languageOptions} from './model';
import {image} from './validation';

/** What a partner or an admin may save as a banner. Apart from lib/banners.ts, so the browser does not load zod. */
const texts=(max:number)=>z.object(Object.fromEntries(languageOptions.map(o=>[o.value,z.string().trim().max(max).optional()]))) as unknown as z.ZodType<BannerText>;
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+'T00:00:00Z');return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===v});
export const bannerInput=z.object({id:z.string().uuid().optional(),version:z.number().int().min(0),venueId:z.string().min(1).max(100),
 title:texts(60),text:texts(120),image:image.refine(v=>!/^https:/.test(v)),from:day,until:day})
 .refine(b=>Object.values(b.title).some(v=>v?.trim()),{message:'invalid_input'})
 .refine(b=>b.until>=b.from&&Date.parse(b.until)-Date.parse(b.from)<=366*86400000,{message:'invalid_date'});
