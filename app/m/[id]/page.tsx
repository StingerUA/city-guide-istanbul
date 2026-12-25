import type {Metadata} from 'next';
import {headers} from 'next/headers';
import {TableMenu} from '@/components/table-menu';
import {VENUE_ID} from '@/lib/hotels';
import {menuIsPublic,venueMenu} from '@/lib/hotels-server';
import {preferredLang} from '@/lib/qr-i18n';
import {optionalSupabaseUser} from '@/lib/supabase/auth';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'City Guide · Menü',robots:{index:false,follow:false}};

/**
 * The QR code on a restaurant table. Real places need an account, so by default the menu opens after sign-in;
 * an admin can open table menus to everyone (QR codes page, action "menuAccess").
 */
export default async function TableMenuPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params,valid=VENUE_ID.test(id);
 const lang=preferredLang((await headers()).get('accept-language'));
 const user=await optionalSupabaseUser(valid?'/m/'+id:'/tourist');
 // Nothing about the place reaches a visitor who is not allowed to see it, not even its name.
 const locked=!user&&!await menuIsPublic();
 const menu=!locked&&valid?await venueMenu(id):null;
 return <TableMenu id={valid?id:''} menu={menu} locked={locked} firstLang={lang}/>;
}
