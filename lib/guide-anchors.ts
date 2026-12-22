import worshipPlaces from './worship-data/places.json';
import guidePlaces from './guide-data/places.json';
import type {Category,Venue} from './model';

/**
 * One small cg_venues row per curated place ("anchor"). The tourist app shows the curated texts; the row
 * makes favourites work and lets admins add photos, coordinates, phone and website later.
 * Rows are inserted with "ignore duplicates", so staff edits are never overwritten.
 */
export const GUIDE_SEED_KEY='guide_seed_v5'; // v5: Islamic Civilisations Museum, Hidiv and hidden Florya pavilion record (insert-ignore preserves staff rows)

type Row={id:string;owner_id:string;status:Venue['status'];city:string;category:Category;is_demo:false;version:number;payload:Venue;updated_at:string};
const stamp='2026-12-13T00:00:00.000Z';
const typeLabel:Record<string,[string,string,string]>={
 mosque:['Cami','Мечеть','Mosque'],church:['Kilise','Церковь','Church'],synagogue:['Sinagog','Синагога','Synagogue'],
};

function anchor(id:string,name:string,category:Category,subcategory:string,district:string,image:string,guide:'worship'|'place',label:[string,string,string],extra:Partial<Venue>={}):Row{
 const payload:Venue={
  id,name,category,subcategory,city:'İstanbul',district,address:district+', İstanbul',lat:0,lng:0,
  description:{tr:label[0]+' · City Guide rehberi',ru:label[1]+' · путеводитель City Guide',en:label[2]+' · City Guide guide'},
  image,gallery:[],phone:'',website:'',open:'',close:'',price:0,currency:'TRY',bookingType:'none',capacity:0,
  alcohol:false,status:'published',isDemo:false,ownerId:'city-guide',updatedAt:stamp,version:1,discount:0,services:[],guide,...extra,
 };
 return {id,owner_id:'city-guide',status:payload.status,city:'İstanbul',category,is_demo:false,version:1,payload,updated_at:stamp};
}

export function guideAnchorRows():Row[]{
 const worship=(worshipPlaces as unknown as {places:{id:string;kind:string;nameTr:string;district:string}[]}).places
  .map(p=>anchor(p.id,p.nameTr,'pray',p.kind,p.district,'/images/worship/'+p.kind+'.svg','worship',typeLabel[p.kind]||['İbadet yeri','Место веры','Place of worship']));
 const places=(guidePlaces as unknown as {places:{id:string;category:Category;subcategory:string;nameTr:string;district:string;address?:string;status?:Venue['status'];phone?:string;website?:string}[]}).places
  .map(p=>anchor(p.id,p.nameTr,p.category,p.subcategory,p.district,'/images/categories/'+p.category+'.webp','place',['City Guide','City Guide','City Guide'],{address:p.address||p.district+', İstanbul',phone:p.phone||'',website:p.website||'',status:p.status||'published'}));
 return [...worship,...places];
}
