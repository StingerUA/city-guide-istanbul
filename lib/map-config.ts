/**
 * Small, dependency-free settings for City Guide's own map. The style itself (lib/map-style.ts,
 * Protomaps layers) and MapLibre load only when a map is shown.
 */
export type MapArchive={
  /** Archive name without ".pmtiles"; tiles are served at /map/tiles/<name>/{z}/{x}/{y}.mvt. */
  name:string;
  minzoom:number;
  maxzoom:number;
  bounds?:[number,number,number,number];
};
export type MapManifest={
  version:1;
  build:string;
  turkey:MapArchive;
  istanbul:MapArchive;
};
export type MapMode='light'|'dark';

/** Viewport limit: Türkiye with a margin (Cyprus, the Aegean islands, the Caucasus border). */
export const MAP_MAX_BOUNDS:[[number,number],[number,number]]=[[22,32.5],[48.5,45.5]];
export const ISTANBUL_CENTER={lat:41.0082,lng:28.9784};
/** Land colour of the Protomaps light/dark flavours, shown in the frame before the tiles arrive. */
export const MAP_LAND:Record<MapMode,string>={light:'#e2dfda',dark:'#1f1f1f'};

const FILE=/^([a-z]{3,20}-\d{8})\.pmtiles$/;

function zoom(value:unknown,fallback:number){
  const n=Number(value);
  return Number.isFinite(n)?Math.min(Math.max(Math.round(n),0),15):fallback;
}
function bounds(value:unknown):MapArchive['bounds']{
  if(!Array.isArray(value)||value.length!==4)return undefined;
  const b=value.map(Number);
  return b.every(Number.isFinite)&&b[0]<b[2]&&b[1]<b[3]?[b[0],b[1],b[2],b[3]]:undefined;
}
function archive(value:unknown,minzoom:number,maxzoom:number):MapArchive|null{
  const a=value as {file?:unknown;minzoom?:unknown;maxzoom?:unknown;bbox?:unknown}|null;
  const name=typeof a?.file==='string'?a.file.match(FILE)?.[1]:undefined;
  if(!name)return null;
  return {name,minzoom:zoom(a?.minzoom,minzoom),maxzoom:zoom(a?.maxzoom,maxzoom),bounds:bounds(a?.bbox)};
}

/** Accepts only a manifest written by scripts/map-tiles.sh. */
export function parseManifest(value:unknown):MapManifest|null{
  const m=value as {version?:unknown;build?:unknown;turkey?:unknown;istanbul?:unknown}|null;
  if(!m||typeof m!=='object'||m.version!==1||typeof m.build!=='string')return null;
  const turkey=archive(m.turkey,0,10),istanbul=archive(m.istanbul,10,15);
  return turkey&&istanbul?{version:1,build:m.build,turkey,istanbul}:null;
}
