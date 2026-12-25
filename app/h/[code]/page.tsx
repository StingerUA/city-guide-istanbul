import type {Metadata} from 'next';
import {headers} from 'next/headers';
import {HotelGuest} from '@/components/hotel-guest';
import {HOTEL_CODE} from '@/lib/hotels';
import {hotelByCode} from '@/lib/hotels-server';
import {preferredLang} from '@/lib/qr-i18n';
import {optionalSupabaseUser} from '@/lib/supabase/auth';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'City Guide · İstanbul',robots:{index:false,follow:false}};

/** The QR code at a hotel reception. Shows the hotel itself, never catalogue places. */
export default async function HotelPage({params}:{params:Promise<{code:string}>}){
 const code=(await params).code.toLowerCase();
 const valid=HOTEL_CODE.test(code);
 const [user,hotel,lang]=[await optionalSupabaseUser(valid?'/h/'+code:'/tourist'),valid?await hotelByCode(code):null,preferredLang((await headers()).get('accept-language'))];
 return <HotelGuest hotel={hotel} signedIn={!!user} firstLang={lang}/>;
}
