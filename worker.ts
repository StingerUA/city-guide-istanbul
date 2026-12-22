import app from 'vinext/server/app-router-entry';
import {PMTiles,type RangeResponse,type Source} from 'pmtiles';
import {AppError} from './lib/errors';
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


const INVESTOR_COOKIE='__Host-cityguide_investor';
const INVESTOR_SESSION_SECONDS=12*60*60;
const INVESTOR_MAX_BODY=2048;
type InvestorRecord={
 content_gzip_base64:string;
 password_salt:string;
 password_hash:string;
 password_iterations:number;
 session_hmac_key:string;
};

function bytesFromHex(value:string):Uint8Array{
 if(!/^(?:[0-9a-f]{2})+$/i.test(value))throw new Error('invalid_hex');
 return Uint8Array.from(value.match(/.{2}/g)!,part=>parseInt(part,16));
}
function arrayBufferFromBytes(value:Uint8Array):ArrayBuffer{
 const copy=new ArrayBuffer(value.byteLength);
 new Uint8Array(copy).set(value);
 return copy;
}
function hexFromBytes(value:Uint8Array):string{
 return Array.from(value,b=>b.toString(16).padStart(2,'0')).join('');
}
function base64Url(value:Uint8Array):string{
 let binary='';for(const byte of value)binary+=String.fromCharCode(byte);
 return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function investorRecord(env:CloudflareEnv):Promise<InvestorRecord>{
 const base=(env.SUPABASE_URL||'').replace(/\/$/,'');
 const key=env.SUPABASE_SECRET_KEY||'';
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base)||!key.startsWith('sb_secret_'))
  throw new Error('investor_storage_unavailable');
 const endpoint=new URL(base+'/rest/v1/cg_private_investor_assets');
 endpoint.searchParams.set('id','eq.investor_page');
 endpoint.searchParams.set('select','content_gzip_base64,password_salt,password_hash,password_iterations,session_hmac_key');
 const response=await fetch(endpoint,{headers:{apikey:key},cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error('investor_storage_unavailable');
 const rows=await response.json() as InvestorRecord[];
 if(!Array.isArray(rows)||!rows.length||!rows[0].content_gzip_base64)throw new Error('investor_asset_missing');
 return rows[0];
}
async function investorPasswordMatches(password:string,record:InvestorRecord):Promise<boolean>{
 if(password.length<1||password.length>128||!Number.isInteger(record.password_iterations)||
    record.password_iterations<600000||record.password_iterations>1200000)return false;
 const material=await crypto.subtle.importKey('raw',arrayBufferFromBytes(new TextEncoder().encode(password)),'PBKDF2',false,['deriveBits']);
 const derived=new Uint8Array(await crypto.subtle.deriveBits(
  {name:'PBKDF2',hash:'SHA-256',salt:arrayBufferFromBytes(bytesFromHex(record.password_salt)),iterations:record.password_iterations},
  material,256
 ));
 const expected=bytesFromHex(record.password_hash);
 if(derived.length!==expected.length)return false;
 let difference=0;for(let i=0;i<derived.length;i++)difference|=derived[i]^expected[i];
 return difference===0;
}
async function investorSessionSignature(payload:string,record:InvestorRecord):Promise<string>{
 const key=await crypto.subtle.importKey(
  'raw',arrayBufferFromBytes(bytesFromHex(record.session_hmac_key)),{name:'HMAC',hash:'SHA-256'},false,['sign']
 );
 const signature=new Uint8Array(await crypto.subtle.sign('HMAC',key,arrayBufferFromBytes(new TextEncoder().encode(payload))));
 return hexFromBytes(signature);
}
async function investorSessionValid(request:Request,record:InvestorRecord):Promise<boolean>{
 const cookie=request.headers.get('Cookie')||'';
 const match=cookie.match(/(?:^|;\s*)__Host-cityguide_investor=([A-Za-z0-9._-]+)/);
 if(!match)return false;
 const parts=match[1].split('.');
 if(parts.length!==3)return false;
 const expires=Number(parts[0]),nonce=parts[1],signature=parts[2];
 const now=Math.floor(Date.now()/1000);
 if(!Number.isSafeInteger(expires)||expires<=now||expires>now+INVESTOR_SESSION_SECONDS+60||
    !/^[A-Za-z0-9_-]{20,64}$/.test(nonce)||!/^[0-9a-f]{64}$/i.test(signature))return false;
 const expected=await investorSessionSignature(expires+'.'+nonce,record);
 let difference=0;for(let i=0;i<expected.length;i++)difference|=expected.charCodeAt(i)^signature.toLowerCase().charCodeAt(i);
 return difference===0;
}
async function createInvestorSession(record:InvestorRecord):Promise<string>{
 const expires=Math.floor(Date.now()/1000)+INVESTOR_SESSION_SECONDS;
 const nonce=base64Url(crypto.getRandomValues(new Uint8Array(24)));
 const payload=expires+'.'+nonce;
 return payload+'.'+await investorSessionSignature(payload,record);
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
function investorLoginHtml(error:boolean){
 const message=error
  ?'<p role="alert" style="color:#fca5a5;margin:0 0 16px">Неверный пароль. Попробуйте ещё раз.</p>'
  :'';
 return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive,nosnippet"><meta name="referrer" content="no-referrer"><title>City Guide · Investor Access</title><style>'+
 '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1224;color:#e5edf9;font:16px/1.5 Inter,system-ui,-apple-system,Segoe UI,sans-serif;padding:24px}'+
 'main{width:min(100%,420px);padding:36px;border:1px solid #263650;border-radius:22px;background:#111c32;box-shadow:0 24px 80px #0007}'+
 '.mark{font-size:12px;letter-spacing:.2em;color:#5eead4;font-weight:800}.lock{font-size:30px;margin:22px 0 8px}h1{font-size:25px;margin:0 0 8px}p{color:#9fb0c9;margin:0 0 22px}'+
 'label{display:block;font-size:13px;color:#c5d1e2;margin-bottom:8px}input{display:block;width:100%;padding:14px;border:1px solid #3a4c69;border-radius:11px;background:#0b1426;color:#fff;font:inherit;outline:none}input:focus{border-color:#2dd4bf;box-shadow:0 0 0 3px #2dd4bf22}'+
 'button{width:100%;margin-top:16px;padding:14px;border:0;border-radius:11px;background:#14b8a6;color:#052b2b;font-weight:800;font:inherit;cursor:pointer}button:hover{background:#2dd4bf}.foot{margin:22px 0 0;font-size:12px;color:#71839e}'+
 '</style></head><body><main><div class="mark">CITY GUIDE</div><div class="lock" aria-hidden="true">◈</div><h1>Investor Relations</h1><p>Закрытый доступ к инвестиционной модели City Guide.</p>'+
 message+
 '<form method="post" action="/investors/index.html"><label for="investor-password">Пароль доступа</label><input id="investor-password" name="password" type="password" required minlength="1" maxlength="128" autocomplete="current-password" autofocus><button type="submit">Открыть страницу</button></form><p class="foot">Confidential · City Guide · Istanbul, Türkiye</p></main></body></html>';
}
function sameOriginInvestorLogin(request:Request){
 const requestOrigin=new URL(request.url).origin;
 const origin=request.headers.get('origin');
 if(origin===requestOrigin)return;
 // Some sandboxed, same-origin browser contexts serialize Origin as "null".
 // Accept only a user-initiated top-level navigation that Fetch Metadata
 // independently confirms was initiated from this exact origin.
 const trustedOpaqueNavigation=origin==='null'&&
  request.headers.get('sec-fetch-site')==='same-origin'&&
  request.headers.get('sec-fetch-mode')==='navigate'&&
  request.headers.get('sec-fetch-dest')==='document'&&
  request.headers.get('sec-fetch-user')==='?1';
 if(!trustedOpaqueNavigation)throw new AppError('forbidden',403);
}
async function investorPage(request:Request,env:CloudflareEnv,nonce:string):Promise<Response>{
 const headers=investorHeaders(nonce);
 if(request.method!=='GET'&&request.method!=='HEAD'&&request.method!=='POST')
  return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD, POST','Cache-Control':'no-store'}});
 let record:InvestorRecord;
 try{record=await investorRecord(env)}catch{
  return new Response('Temporarily unavailable',{status:503,headers});
 }
 if(request.method==='POST'){
  try{
   sameOriginInvestorLogin(request);
   const type=request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
   if(type!=='application/x-www-form-urlencoded')
    return new Response(investorLoginHtml(false),{status:415,headers});
   await enforceLimit(env.AUTH_ACCOUNT_RATE_LIMITER,'investor:'+(request.headers.get('cf-connecting-ip')||'unknown'));
   const raw=new TextDecoder('utf-8',{fatal:true}).decode(await boundedBody(request,INVESTOR_MAX_BODY));
   const password=new URLSearchParams(raw).get('password')||'';
   const valid=await investorPasswordMatches(password,record);
   if(!valid)return new Response(investorLoginHtml(true),{status:401,headers});
   const token=await createInvestorSession(record);
   const response=new Response(null,{status:303,headers:{Location:'/investors/index.html','Cache-Control':'no-store'}});
   response.headers.set('Set-Cookie',INVESTOR_COOKIE+'='+token+'; Path=/; Max-Age='+INVESTOR_SESSION_SECONDS+'; HttpOnly; Secure; SameSite=Strict');
   response.headers.set('X-Robots-Tag','noindex, nofollow, noarchive, nosnippet');
   return response;
  }catch(error){
   const rateLimited=error instanceof AppError&&error.status===429;
   const status=error instanceof AppError?error.status:400;
   const response=new Response(investorLoginHtml(false),{status:rateLimited?429:status,headers});
   if(rateLimited)response.headers.set('Retry-After','60');
   return response;
  }
 }
 if(!await investorSessionValid(request,record)){
  const response=new Response(investorLoginHtml(false),{status:200,headers});
  if((request.headers.get('Cookie')||'').includes(INVESTOR_COOKIE+'='))
   response.headers.append('Set-Cookie',INVESTOR_COOKIE+'=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict');
  return response;
 }
 try{
  const binary=Uint8Array.from(atob(record.content_gzip_base64),c=>c.charCodeAt(0));
  const stream=new Blob([binary]).stream().pipeThrough(new DecompressionStream('gzip'));
  let html=await new Response(stream).text();
  // The source is trusted project-owned HTML. A per-response nonce allows the
  // inline application script while the same-origin frame policy permits its
  // own iframe embed snippet, without making the page public.
  html=html.replace(/<script\b(?![^>]*\bsrc\s*=)([^>]*)>/gi,'<script nonce="'+nonce+'"$1>');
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
