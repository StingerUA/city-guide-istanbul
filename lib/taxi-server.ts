import {list,patch,insertIgnore} from '@/lib/supabase/data';
import {AppError} from './errors';
import {DEFAULT_TARIFF,type TaxiTariff} from './taxi';
import {tariffInput} from './taxi-input';

/** The taxi tariff an admin keeps up to date (cg_meta); the built-in one from July 2026 until then. */
const KEY='taxi_tariff';

export async function taxiTariff():Promise<TaxiTariff>{
 const row=(await list<{value:string}>('cg_meta',{key:'eq.'+KEY},'value'))[0];
 if(!row)return DEFAULT_TARIFF;
 try{const p=tariffInput.safeParse(JSON.parse(row.value));return p.success?p.data:DEFAULT_TARIFF}catch{return DEFAULT_TARIFF}
}
export async function saveTariff(input:TaxiTariff){
 const old=(await list<{value:string}>('cg_meta',{key:'eq.'+KEY},'value'))[0],current=await taxiTariff();
 if(current.version!==input.version)throw new AppError('conflict',409);
 const value=JSON.stringify({...input,version:input.version+1});
 // The old text is part of the condition, so two admins cannot overwrite each other.
 if(old){const rows=await patch('cg_meta',{key:'eq.'+KEY,value:'eq.'+old.value},{value});if(!rows.length)throw new AppError('conflict',409)}
 else await insertIgnore('cg_meta',[{key:KEY,value}],'key');
}
