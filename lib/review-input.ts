import {z} from 'zod';
import {REVIEW_PHOTOS,REVIEW_TEXT} from './reviews';
/** Stars are required; words and photos are up to the traveller. Photos are the traveller's own uploads. */
export const reviewInput=z.object({venueId:z.string().min(1).max(100),rating:z.number().int().min(1).max(5),text:z.string().trim().max(REVIEW_TEXT),
 photos:z.array(z.string().regex(/^\/api\/media\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)).max(REVIEW_PHOTOS).refine(v=>new Set(v).size===v.length)});
