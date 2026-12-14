import CityGuide from '../city-guide';
import {optionalSupabaseUser} from '@/lib/supabase/auth';
import {profile} from '@/lib/server';
export const dynamic='force-dynamic';
export default async function PartnerPage(){
  // Without an account the panel opens as a preview filled with sample data (lib/guest-demo.ts).
  const user=await optionalSupabaseUser('/partner');
  if(!user)return <CityGuide surface="partner" guest/>;
  // Everyone signed in stays here: partners and admins get the panel, other visitors see the
  // business application (the server gives them only their own application, see lib/server.ts).
  await profile();
  return <CityGuide surface="partner"/>;
}
