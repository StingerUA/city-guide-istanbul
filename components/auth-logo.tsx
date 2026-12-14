/** Centred City Guide emblem for the sign-in, password reset and recovery pages. */
export function AuthLogo({size=128}:{size?:number}){
  return <h1 style={{margin:0,lineHeight:0,display:'flex',justifyContent:'center'}}>
    <img src="/images/city-guide-emblem.webp" alt="City Guide" width={size} height={size}
      style={{display:'block',width:size,height:size,borderRadius:Math.round(size*0.22),
        boxShadow:'0 12px 30px rgba(170,12,78,.22)'}}/>
  </h1>;
}
