import {layers,namedFlavor} from '@protomaps/basemaps';
import type {LayerSpecification,StyleSpecification,VectorSourceSpecification} from 'maplibre-gl';
import type {Lang} from './model';
import type {MapArchive,MapManifest,MapMode} from './map-config';

/**
 * City Guide's own map (no Google, no API keys): OpenStreetMap data cut from the free Protomaps
 * build by scripts/map-tiles.sh and served by worker.ts from our R2 bucket.
 *
 *  - "turkey"   — all of Türkiye and its neighbours up to zoom 10: cities, highways, borders.
 *                 MapLibre stretches it beyond zoom 10, so other provinces stay readable.
 *  - "istanbul" — İstanbul and surroundings from zoom 10 to 15: every street, building and POI.
 *
 * The İstanbul layers are drawn above the Türkiye ones. Their land and water polygons are opaque,
 * so inside İstanbul they cover the coarse map completely; outside it the coarse map shows through.
 */
// App language -> Protomaps label language (OpenStreetMap name:xx, falling back to the local name).
const LABEL_LANG:Record<Lang,string>={ru:'ru',tr:'tr',en:'en',de:'de',fr:'fr',es:'es',it:'it',pt:'pt',
  ar:'ar',zh:'zh-Hans',ja:'ja',ko:'ko'};

/** Scheme the map component registers to fetch tiles with a timeout and retries (MAP_TILE_SCHEME). */
export const MAP_TILE_SCHEME='citymap';

/** Vector source for one archive; the Worker serves its tiles one request each. */
export function mapSource(archive:MapArchive,origin:string):VectorSourceSpecification{
  const host=origin.replace(/^https?:\/\//,'');
  return {type:'vector',tiles:[MAP_TILE_SCHEME+'://'+host+'/map/tiles/'+archive.name+'/{z}/{x}/{y}.mvt'],
    minzoom:archive.minzoom,maxzoom:archive.maxzoom,...(archive.bounds?{bounds:archive.bounds}:{})};
}

export function mapStyle(manifest:MapManifest|null,mode:MapMode,lang:Lang,origin:string):StyleSpecification{
  const flavor=namedFlavor(mode);
  const labelLang=LABEL_LANG[lang]||'tr';
  const coarse=layers('turkey',flavor,{lang:labelLang}) as LayerSpecification[];
  // Land colour instead of the flavour's grey, so a map still loading looks like a map, not an error.
  const background=coarse.filter(layer=>layer.type==='background')
    .map(layer=>({...layer,paint:{...('paint' in layer?layer.paint:{}),'background-color':flavor.earth}}) as LayerSpecification);
  const style:StyleSpecification={
    version:8,
    glyphs:origin+'/map/fonts/{fontstack}/{range}.pbf',
    sprite:origin+'/map/sprites/v4/'+mode,
    sources:{},
    layers:background
  };
  if(!manifest)return style;
  style.sources={turkey:mapSource(manifest.turkey,origin),istanbul:mapSource(manifest.istanbul,origin)};
  const minzoom=manifest.istanbul.minzoom;
  const detailed=(layers('istanbul',flavor,{lang:labelLang}) as LayerSpecification[])
    .filter(layer=>layer.type!=='background')
    .map(layer=>({...layer,id:'ist-'+layer.id,minzoom:Math.max(layer.minzoom??0,minzoom)}) as LayerSpecification);
  style.layers=[
    ...background,
    ...coarse.filter(layer=>layer.type!=='background').map(layer=>({...layer,id:'tr-'+layer.id}) as LayerSpecification),
    ...detailed
  ];
  return style;
}
