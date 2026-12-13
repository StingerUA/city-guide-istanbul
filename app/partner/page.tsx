import CityGuide from '../city-guide';
import {requireSupabaseUser} from '@/lib/supabase/auth';
import {profile} from '@/lib/server';
export const dynamic='force-dynamic';
export default async function PartnerPage(){
  await requireSupabaseUser('/partner');
  // Everyone signed in stays here: partners and admins get the panel, other visitors see the
  // business application (the server gives them only their own application, see lib/server.ts).
  await profile();
  return <CityGuide surface="partner"/>;
}
