import app from 'vinext/server/app-router-entry';
import {PMTiles,type RangeResponse,type Source} from 'pmtiles';
import {AppError} from './lib/errors';
import {prepareInvestorHtml} from './lib/investor-html.mjs';
import {boundedBody,enforceLimit,sameOrigin,securityHeaders} from './lib/http-security';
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
   // Investor Relations is served from a private Supabase row after a password check.
   if(url.pathname==='/investors/index.html')return await investorPage(request,env,nonce);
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


const INVESTOR_ACCESS_COOKIE='__Host-cg_access_token';
const INVESTOR_REFRESH_COOKIE='__Host-cg_refresh_token';
const LEGACY_INVESTOR_COOKIE='__Host-cityguide_investor';
type InvestorRecord={content_gzip_base64:string};
type InvestorSessionContext={active?:boolean;aal?:string;requires_mfa?:boolean};

function requestCookie(request:Request,name:string):string{
 for(const item of (request.headers.get('cookie')||'').split(';')){
  const part=item.trim(),separator=part.indexOf('=');
  if(separator>0&&part.slice(0,separator)===name)return part.slice(separator+1);
 }
 return '';
}
function clearLegacyInvestorCookie(headers:Headers){
 headers.append('Set-Cookie',LEGACY_INVESTOR_COOKIE+'=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict');
}
function investorRedirect(location:string,headers:Headers):Response{
 const result=new Headers(headers);
 result.set('Location',location);
 return new Response(null,{status:302,headers:result});
}
function investorSignInRedirect(request:Request,headers:Headers):Response{
 const returnTo='/investors/index.html';
 const refresh=requestCookie(request,INVESTOR_REFRESH_COOKIE);
 return investorRedirect(refresh
  ?'/api/auth/refresh?return_to='+encodeURIComponent(returnTo)
  :'/signin?return_to='+encodeURIComponent(returnTo),headers);
}
function investorForbiddenHtml(){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive,nosnippet"><title>Access restricted · City Guide</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1224;color:#e5edf9;font:16px/1.5 system-ui;padding:24px"><main style="max-width:520px;padding:32px;border:1px solid #263650;border-radius:20px;background:#111c32"><p style="color:#5eead4;font-weight:800;letter-spacing:.16em">CITY GUIDE</p><h1>Administrator access only</h1><p>This private page is available only to the three designated City Guide administrators.</p><a href="/tourist" style="color:#5eead4">Return to City Guide</a></main></body></html>';
}
async function investorAuthorized(request:Request,env:CloudflareEnv,headers:Headers):Promise<'allowed'|'denied'|Response>{
 const accessToken=requestCookie(request,INVESTOR_ACCESS_COOKIE);
 if(!accessToken)return investorSignInRedirect(request,headers);
 const base=(env.SUPABASE_URL||'').replace(/\/$/,'');
 const apiKey=env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_SECRET_KEY||'';
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base)||!apiKey)
  return new Response('Authentication service unavailable',{status:503,headers});
 const authHeaders={apikey:apiKey,Authorization:'Bearer '+accessToken};
 try{
  const userResponse=await fetch(base+'/auth/v1/user',{
   headers:authHeaders,cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  if(!userResponse.ok)return investorSignInRedirect(request,headers);
  const user=await userResponse.json() as {id?:string;email?:string;email_confirmed_at?:string|null};
  if(!user.id||!user.email||!user.email_confirmed_at)return investorSignInRedirect(request,headers);
  const rpcHeaders={...authHeaders,'Content-Type':'application/json'};
  const sessionResponse=await fetch(base+'/rest/v1/rpc/cg_session_context',{
   method:'POST',headers:rpcHeaders,body:'{}',cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  if(!sessionResponse.ok){
   if(sessionResponse.status===401||sessionResponse.status===403)return investorSignInRedirect(request,headers);
   return new Response('Authentication service unavailable',{status:503,headers});
  }
  const session=await sessionResponse.json() as InvestorSessionContext;
  if(session.active!==true)return investorSignInRedirect(request,headers);
  if(session.requires_mfa===true&&session.aal!=='aal2'){
   return investorRedirect('/security?return_to='+encodeURIComponent('/investors/index.html'),headers);
  }
  const permissionResponse=await fetch(base+'/rest/v1/rpc/cg_can_access_investor_page',{
   method:'POST',headers:rpcHeaders,body:'{}',cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  if(!permissionResponse.ok)return new Response('Authorization service unavailable',{status:503,headers});
  return await permissionResponse.json()===true?'allowed':'denied';
 }catch{
  return new Response('Authentication service unavailable',{status:503,headers});
 }
}
async function investorRecord(env:CloudflareEnv):Promise<InvestorRecord>{
 const base=(env.SUPABASE_URL||'').replace(/\/$/,'');
 const key=env.SUPABASE_SECRET_KEY||'';
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base)||!key.startsWith('sb_secret_'))
  throw new Error('investor_storage_unavailable');
 const endpoint=new URL(base+'/rest/v1/cg_private_investor_assets');
 endpoint.searchParams.set('id','eq.investor_page');
 endpoint.searchParams.set('select','content_gzip_base64');
 const response=await fetch(endpoint,{headers:{apikey:key},cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error('investor_storage_unavailable');
 const rows=await response.json() as InvestorRecord[];
 if(!Array.isArray(rows)||!rows.length||!rows[0].content_gzip_base64)throw new Error('investor_asset_missing');
 return rows[0];
}
function investorHeaders(nonce:string){
 return new Headers({
  'Content-Type':'text/html; charset=utf-8',
  'Cache-Control':'private, no-store, max-age=0',
  'Pragma':'no-cache',
  'Vary':'Cookie',
  'X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet',
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'SAMEORIGIN',
  'Referrer-Policy':'no-referrer',
  'Strict-Transport-Security':'max-age=31536000',
  'Cross-Origin-Resource-Policy':'same-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy':[
   "default-src 'self'",
   "script-src 'self' 'nonce-"+nonce+"'",
   "script-src-attr 'unsafe-inline'",
   "style-src 'self' 'unsafe-inline'",
   "img-src 'self' https: data: blob:",
   "font-src 'self' data:",
   "connect-src 'self'",
   "frame-src 'self' https://www.openstreetmap.org",
   "object-src 'none'",
   "base-uri 'none'",
   "form-action 'self'",
   "frame-ancestors 'self'",
   "worker-src 'self'",
   'upgrade-insecure-requests'
  ].join('; ')
 });
}
async function investorPage(request:Request,env:CloudflareEnv,nonce:string):Promise<Response>{
 const headers=investorHeaders(nonce);
 clearLegacyInvestorCookie(headers);
 if(request.method!=='GET'&&request.method!=='HEAD')
  return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD','Cache-Control':'no-store'}});
 const authorization=await investorAuthorized(request,env,headers);
 if(authorization instanceof Response)return authorization;
 if(authorization==='denied')
  return new Response(request.method==='HEAD'?null:investorForbiddenHtml(),{status:403,headers});
 let record:InvestorRecord;
 try{record=await investorRecord(env)}catch{
  return new Response('Temporarily unavailable',{status:503,headers});
 }
 try{
  const binary=Uint8Array.from(atob(record.content_gzip_base64),c=>c.charCodeAt(0));
  const stream=new Blob([binary]).stream().pipeThrough(new DecompressionStream('gzip'));
  let html=await new Response(stream).text();
  // Apply the page's Turkish-first language defaults and the CSP nonce.
  // The nonce is essential: without it, the browser blocks the page's language
  // switcher and interactive financial model before any click handler runs.
  html=prepareInvestorHtml(html,nonce);
  return new Response(request.method==='HEAD'?null:html,{status:200,headers});
 }catch{
  return new Response('Investor page unavailable',{status:503,headers});
 }
}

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
