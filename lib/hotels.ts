import type {Lang} from './model';

/** A hotel with its own QR link (/h/<code>). Hotels are not catalogue places: they never appear in the guide. */
export type Hotel={id:string;code:string;active:boolean;version:number;name:string;address:string;district:string;
 lat:number;lng:number;phone:string;note:string;createdAt:string;updatedAt:string;
 /** Last 30 days, counted without any data about the guest. */
 opens:number;signins:number;langs:{lang:Lang;n:number}[]};
/** What the hotel page may show and the guest's phone remembers. */
export type HotelCard=Pick<Hotel,'code'|'name'|'address'|'district'|'lat'|'lng'|'phone'>;

/** Printed codes always lead to the main address, whichever site they were made on. */
export const PUBLIC_ORIGIN='https://cityguidetr.com';
export const HOTEL_CODE=/^[a-z0-9]{6}$/;
export const VENUE_ID=/^[A-Za-z0-9-]{3,100}$/;
export const hotelUrl=(code:string)=>PUBLIC_ORIGIN+'/h/'+code;
export const menuUrl=(venueId:string)=>PUBLIC_ORIGIN+'/m/'+venueId;

/** Six characters that are hard to misread when typed from paper (no 0/o, 1/i/l). */
const alphabet='abcdefghjkmnpqrstuvwxyz23456789';
export function newHotelCode(random:(n:number)=>Uint8Array=n=>crypto.getRandomValues(new Uint8Array(n))):string{
 let code='';
 while(code.length<6)for(const byte of random(12))if(byte<alphabet.length*8&&code.length<6)code+=alphabet[byte%alphabet.length];
 return code;
}
