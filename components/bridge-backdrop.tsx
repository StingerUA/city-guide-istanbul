'use client';
import {PhotoCrossfade} from '@/components/photo-crossfade';
import {useDayPhase} from '@/components/use-day-phase';

const src=(name:string,w:number)=>`/images/bridge/bridge-${name}-${w}.webp`;

/**
 * Bosphorus Bridge photo behind the home header: morning, midday and sunset by
 * day, and at night the bridge lights take the colour of the chosen theme.
 */
export function BridgeBackdrop({theme}:{theme:string}){
 const day=useDayPhase();
 const phase=day==='dawn'?'morning':day==='evening'?'sunset':day;
 const name=phase?phase==='night'?'night-'+(['pink','blue','green'].includes(theme)?theme:'pink'):phase:null;
 return <div className="bridge-backdrop" data-phase={phase||'night'} aria-hidden="true">
  <PhotoCrossfade name={name} src={src} widths={[960,1600,2400]} sizes="100vw"/>
 </div>;
}
