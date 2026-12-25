/** The real type of an uploaded picture by its first bytes; the browser's word is not enough. */
export function imageType(bytes:Uint8Array):'image/jpeg'|'image/png'|'image/webp'|null{
 const at=(offset:number,signature:number[])=>signature.every((value,i)=>bytes[offset+i]===value);
 if(bytes.length<32)return null;
 if(at(0,[255,216,255]))return 'image/jpeg';
 if(at(0,[137,80,78,71,13,10,26,10]))return 'image/png';
 if(at(0,[82,73,70,70])&&at(8,[87,69,66,80]))return 'image/webp';
 return null;
}
