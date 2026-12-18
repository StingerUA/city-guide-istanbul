import app from 'vinext/server/app-router-entry';
import {PMTiles,type RangeResponse,type Source} from 'pmtiles';
import {AppError} from './lib/errors';
import {enforceLimit,sameOrigin,securityHeaders} from './lib/http-security';
import {canonicalRedirect,routeForSite,siteForOrigin,siteOrigins} from './lib/sites';

export default {
 async fetch(request:Request,env:CloudflareEnv,ctx:ExecutionContext){
  const url=new URL(request.url);
  const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
  let response:Response;
  const sites=siteOrigins(env);
  const site=siteForOrigin(url.origin,sites);
  try{
   const allowed=(env.APP_ORIGINS||'https://city-guide-istanbul.nncdecdgc.workers.dev').split(',').map(s=>s.trim());
   const local=['localhost','127.0.0.1'].includes(url.hostname);
   if(!allowed.includes(url.origin)&&!local)throw new AppError('invalid_host',421);
   const canonical=canonicalRedirect(url,sites);
   if(canonical)return withSecurity(new Response(null,{status:301,headers:{Location:canonical}}),undefined,site);
   // Partner and admin sites are separate addresses served by this same worker.
   const decision=routeForSite(site,url,sites);
   if(decision&&'status' in decision)throw new AppError(decision.error,decision.status);
   if(decision)return withSecurity(new Response(null,{status:302,headers:{Location:decision.redirect}}),undefined,site);
   // Short Wikimedia Commons clips live in the city-guide-media R2 bucket (see scripts/wikimedia-gallery.py).
   if(url.pathname.startsWith('/media/'))return withSecurity(await serveMedia(request,url,env),undefined,site);
   // Our own map tiles (Türkiye overview + detailed İstanbul) live in the same bucket under map/
   // (see scripts/map-tiles.sh). Fonts and sprites under /map/ are static assets and never reach here.
   if(url.pathname.startsWith('/map/'))return withSecurity(await serveMap(request,url,env),undefined,site);
   // Never trust user-supplied proxy identity or revalidation headers.
   if(url.pathname.startsWith('/api/')){
    const mutation=!['GET','HEAD','OPTIONS'].includes(request.method);
    if(mutation)sameOrigin(request);
    // Cross-site requests to refresh are blocked, except real top-level page navigations:
    // the Android app (TWA) opens the site with an android-app:// initiator, which Chrome reports as cross-site.
    const topLevelNavigation=request.method==='GET'&&request.headers.get('sec-fetch-mode')==='navigate'&&
      request.headers.get('sec-fetch-dest')==='document';
    if(url.pathname.startsWith('/api/auth/refresh')&&request.headers.get('sec-fetch-site')==='cross-site'&&!topLevelNavigation)
      throw new AppError('forbidden',403);
    const ip=request.headers.get('cf-connecting-ip')||'unknown';
    const kind=url.pathname.startsWith('/api/auth/')?'auth':url.pathname==='/api/upload'?'upload':mutation?'write':'read';
    const binding=kind==='auth'?env.AUTH_RATE_LIMITER:kind==='upload'?env.UPLOAD_RATE_LIMITER:
      kind==='write'?env.WRITE_RATE_LIMITER:env.READ_RATE_LIMITER;
    await enforceLimit(binding,kind+':'+ip);
   }
   const forwarded=new Headers(request.headers);
   forwarded.set('Content-Security-Policy',securityHeaders(nonce)['Content-Security-Policy']);
   forwarded.set('x-nonce',nonce);
   response=await app.fetch(new Request(request,{headers:forwarded}),env,ctx);
  }catch(e){
   const known=e instanceof AppError;
   // Never log tokens, request bodies, query strings, or raw upstream errors.
   if(!known)console.error(JSON.stringify({event:'request_failed',code:'internal_error'}));
   response=Response.json({error:known?e.code:'internal_error'},
     {status:known?e.status:500,headers:{'Cache-Control':'no-store'}});
  }
  const html=response.headers.get('content-type')?.includes('text/html');
  response=withSecurity(response,html?nonce:undefined,site);
  if(url.pathname.startsWith('/api/')||html)response.headers.set('Cache-Control','private, no-store');
  if(response.status===429)response.headers.set('Retry-After','60');
  // The framework receives the nonce before rendering and applies it to its own
  // scripts. Never blindly add a trusted nonce to arbitrary response script tags.
  return response;
 }
};

const MEDIA_KEY=/^videos\/[a-z0-9-]{1,80}\.(mp4|webp)$/;

async function serveMedia(request:Request,url:URL,env:CloudflareEnv):Promise<Response>{
 const key=url.pathname.slice('/media/'.length);
 if(!MEDIA_KEY.test(key))return methodGuard(request)||new Response('Not found',{status:404});
 return serveObject(request,env,key,'public, max-age=31536000, immutable');
}

// Tile archives are dated and never change once uploaded; the manifest names the current pair.
const MAP_TILES=/^map\/[a-z]{3,20}-\d{8}\.pmtiles$/;

// One map tile per request: /map/tiles/<archive>/<z>/<x>/<y>.mvt. The Worker reads the archive's
// directories from R2 itself (cached per isolate), so the browser makes one request per tile instead
// of fetching the header and directories first — far fewer round trips on slow connections.
const MAP_TILE_URL=/^\/map\/tiles\/([a-z]{3,20}-\d{8})\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.mvt$/;

class R2Archive implements Source{
 constructor(private bucket:R2Bucket,private key:string){}
 getKey(){return this.key}
 async getBytes(offset:number,length:number):Promise<RangeResponse>{
  const object=await this.bucket.get(this.key,{range:{offset,length}});
  if(!object||!('body' in object))throw new MapArchiveMissing(this.key);
  return {data:await object.arrayBuffer(),etag:object.etag};
 }
}
class MapArchiveMissing extends Error{}
const archives=new Map<string,PMTiles>();

async function serveMapTile(request:Request,env:CloudflareEnv,match:RegExpMatchArray):Promise<Response>{
 const refused=methodGuard(request);
 if(refused)return refused;
 const [,name,zText,xText,yText]=match;
 const z=Number(zText),x=Number(xText),y=Number(yText);
 if(!env.MEDIA||z>15||x>=2**z||y>=2**z)return new Response('Not found',{status:404});
 const key='map/'+name+'.pmtiles';
 let archive=archives.get(key);
 if(!archive){
  if(archives.size>=8)archives.clear();
  archive=new PMTiles(new R2Archive(env.MEDIA,key));
  archives.set(key,archive);
 }
 const cache='public, max-age=31536000, immutable';
 let tile:RangeResponse|undefined;
 try{
  tile=await archive.getZxy(z,x,y);
 }catch(error){
  archives.delete(key);
  if(error instanceof MapArchiveMissing)return new Response('Not found',{status:404});
  throw error;
 }
 // An empty tile (open sea, outside the area): MapLibre draws nothing and does not retry.
 if(!tile)return new Response(null,{status:204,headers:{'Cache-Control':cache}});
 // getZxy returns the tile already unpacked; the runtime gzips it again on the way out.
 const headers=new Headers({'Content-Type':'application/vnd.mapbox-vector-tile','Cache-Control':cache,
  'Content-Encoding':'gzip','Cross-Origin-Resource-Policy':'same-origin'});
 return new Response(request.method==='HEAD'?null:tile.data,{headers});
}

async function serveMap(request:Request,url:URL,env:CloudflareEnv):Promise<Response>{
 const tileMatch=url.pathname.match(MAP_TILE_URL);
 if(tileMatch)return serveMapTile(request,env,tileMatch);
 const key=url.pathname.slice(1);
 if(key==='map/manifest.json')return serveObject(request,env,key,'public, max-age=300');
 if(MAP_TILES.test(key))return serveObject(request,env,key,'public, max-age=31536000, immutable');
 return methodGuard(request)||new Response('Not found',{status:404});
}

function methodGuard(request:Request){
 return request.method==='GET'||request.method==='HEAD'?null:new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
}

async function serveObject(request:Request,env:CloudflareEnv,key:string,cacheControl:string):Promise<Response>{
 const refused=methodGuard(request);
 if(refused)return refused;
 if(!env.MEDIA)return new Response('Not found',{status:404});
 const object=await env.MEDIA.get(key,{range:request.headers,onlyIf:request.headers});
 if(!object)return new Response('Not found',{status:404});
 const headers=new Headers();
 object.writeHttpMetadata(headers);
 headers.set('ETag',object.httpEtag);
 headers.set('Accept-Ranges','bytes');
 headers.set('Cache-Control',cacheControl);
 headers.set('Cross-Origin-Resource-Policy','same-origin');
 if(!('body' in object))return new Response(null,{status:304,headers});
 const range=object.range as {offset?:number;length?:number}|undefined;
 if(range&&request.headers.has('range')){
  const start=range.offset??0,length=range.length??object.size-start;
  headers.set('Content-Range',`bytes ${start}-${start+length-1}/${object.size}`);
  headers.set('Content-Length',String(length));
  return new Response(request.method==='HEAD'?null:object.body,{status:206,headers});
 }
 headers.set('Content-Length',String(object.size));
 return new Response(request.method==='HEAD'?null:object.body,{headers});
}

function withSecurity(input:Response,nonce:string|undefined,site:string){
 const response=new Response(input.body,input);
 for(const [name,value]of Object.entries(securityHeaders(nonce)))response.headers.set(name,value);
 if(response.status>=300&&response.status<400)response.headers.set('Cache-Control','private, no-store');
 // Keep the partner and admin addresses out of search engines.
 if(site==='partner'||site==='admin')response.headers.set('X-Robots-Tag','noindex, nofollow');
 response.headers.delete('X-Powered-By');
 return response;
}
