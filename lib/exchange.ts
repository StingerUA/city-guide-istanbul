/** Currency converter: rates are given as units of a currency for one lira. */
export const CURRENCIES=['TRY','USD','EUR','RUB','GBP','SAR','IQD'] as const;
export type Currency=typeof CURRENCIES[number];
export const isCurrency=(v:unknown):v is Currency=>CURRENCIES.includes(v as Currency);
export function convert(amount:number,from:Currency,to:Currency,rates:Record<string,number>):number|null{
 const a=rates[from],b=rates[to];return a>0&&b>0&&Number.isFinite(amount)?amount/a*b:null;
}
/** "1 250,5" and "1250.5" are both read; null while the field is empty or holds something else. */
export function readAmount(text:string):number|null{
 const s=text.replace(/[\s\u00a0\u202f']/g,'').replace(',','.');
 return /^\d{1,12}(\.\d{0,4})?$/.test(s)?Number(s):null;
}
