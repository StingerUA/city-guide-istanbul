import {handleError} from '@/lib/server';
import {taxiTariff} from '@/lib/taxi-server';
export const dynamic='force-dynamic';
/** The public taxi tariff: no account needed, nothing about the visitor is read or stored. */
export async function GET(){
 try{return Response.json(await taxiTariff(),{headers:{'Cache-Control':'public, max-age=300'}})}catch(e){return handleError(e)}
}
