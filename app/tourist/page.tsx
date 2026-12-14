import CityGuide from '../city-guide';
import {optionalSupabaseUser} from '@/lib/supabase/auth';
export const dynamic='force-dynamic';
export default async function TouristPage(){
  // Without an account the app opens as a preview with sample places only (lib/guest-demo.ts).
  const user=await optionalSupabaseUser('/tourist');
  return <CityGuide surface="tourist" guest={!user}/>;
}
