/**
 * Small, dependency-free settings for City Guide's own map. The style itself (lib/map-style.ts,
 * Protomaps layers) and MapLibre load only when a map is shown.
 */
export type MapManifest={
  version:1;
  build:string;
  turkey:{file:string};
  istanbul:{file:string;minzoom:number};
};
export type MapMode='light'|'dark';

/** Viewport limit: Türkiye with a margin (Cyprus, the Aegean islands, the Caucasus border). */
export const MAP_MAX_BOUNDS:[[number,number],[number,number]]=[[22,32.5],[48.5,45.5]];
export const ISTANBUL_CENTER={lat:41.0082,lng:28.9784};
/** Land colour of the Protomaps light/dark flavours, shown in the frame before the tiles arrive. */
export const MAP_LAND:Record<MapMode,string>={light:'#e2dfda',dark:'#1f1f1f'};

const FILE=/^[a-z]{3,20}-\d{8}\.pmtiles$/;

/** Accepts only a manifest written by scripts/map-tiles.sh. */
export function parseManifest(value:unknown):MapManifest|null{
  const m=value as MapManifest|null;
  if(!m||typeof m!=='object'||m.version!==1||typeof m.build!=='string')return null;
  if(!FILE.test(m.turkey?.file||'')||!FILE.test(m.istanbul?.file||''))return null;
  const minzoom=Number(m.istanbul.minzoom);
  return {version:1,build:m.build,turkey:{file:m.turkey.file},
    istanbul:{file:m.istanbul.file,minzoom:Number.isFinite(minzoom)?Math.min(Math.max(minzoom,0),15):10}};
}
