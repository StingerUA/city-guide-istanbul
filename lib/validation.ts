import {z} from 'zod';
import {categories,MENU_MAX} from './model';
const optionalText=z.string().max(4000).optional();
// Russian, Turkish and English are required keys; the other nine app languages are kept when filled in.
export const text3=z.object({ru:z.string().max(4000),tr:z.string().max(4000),en:z.string().max(4000),
 de:optionalText,fr:optionalText,es:optionalText,it:optionalText,pt:optionalText,ar:optionalText,zh:optionalText,ja:optionalText,ko:optionalText});
const time=z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/);
const https=z.string().max(2048).refine(v=>!v||/^https:\/\//.test(v));
export const sourceInput=z.object({kind:z.enum(['partner','editorial','official','wikimedia','osm','other']),name:z.string().trim().max(160),url:https});
export const image=z.string().max(2048).refine(v=>!v||/^\/images\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(webp|png|jpe?g|svg)$/.test(v)||/^\/api\/media\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v)||/^https:\/\//.test(v));
export const venueInput=z.object({id:z.string().max(100).optional(),version:z.number().int().min(0).optional(),name:z.string().trim().min(2).max(160),category:z.enum(categories),subcategory:z.string().max(100),city:z.string().trim().min(2).max(100),district:z.string().max(100),address:z.string().max(500),lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),description:text3,image,gallery:z.array(image).max(60),locations:z.array(z.object({id:z.string().uuid(),label:z.string().trim().min(1).max(100),address:z.string().max(500),lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180)})).min(1).max(50).optional(),phone:z.string().max(40),website:https,open:time,close:time,price:z.number().min(0).max(1000000),currency:z.enum(['TRY','USD','EUR']),bookingType:z.enum(['table','rental','appointment','ticket','stay','none']),capacity:z.number().int().min(0).max(10000),alcohol:z.boolean(),barberAudience:z.enum(['men','both','women']).optional(),status:z.enum(['draft','pending','published','archived']),discount:z.number().min(0).max(90),services:z.array(z.object({id:z.string().max(100),name:text3,section:text3.optional(),price:z.number().min(0).max(1000000),duration:z.number().int().min(1).max(1440),image})).max(MENU_MAX),
 source:sourceInput.optional(),checkedAt:z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional()})
 // Bookable places need opening hours and room for at least one guest.
 .refine(v=>v.bookingType==='none'||(!!v.open&&!!v.close&&v.capacity>=1),{message:'invalid_hours'});
export const bookingInput=z.object({id:z.string().uuid(),venueId:z.string().max(100),locationId:z.string().max(80).optional(),name:z.string().trim().min(2).max(150),phone:z.string().max(40),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),endDate:z.string().max(10),guests:z.number().int().min(1).max(100),payment:z.enum(['onsite','demo']),note:z.string().max(1000)});
