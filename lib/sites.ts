/**
 * One codebase, three web addresses:
 *  - tourist site (the main worker, also used by the Android app),
 *    each on its own domain (cityguidetr.com) and on its workers.dev address,
 *  - partner site and admin site (small proxy workers that forward to the main worker
 *    through a Cloudflare service binding, so the browser keeps their own address).
 * The main worker decides which part of the app to serve from the request's origin.
 * Without PARTNER_ORIGIN / ADMIN_ORIGIN everything is served from one address (local dev).
 */
export type Site='tourist'|'partner'|'admin';
export type SiteMode=Site|'all';
type SiteEnv={APP_ORIGINS?:string;PARTNER_ORIGIN?:string;ADMIN_ORIGIN?:string};
/** Each site can answer on several addresses (own domain + workers.dev); lists keep the configured order. */
export type SiteOrigins={tourist:string[];partner:string[];admin:string[]};

const DEFAULT_TOURIST='https://city-guide-istanbul.nncdecdgc.workers.dev';
const list=(value?:string)=>(value||'').split(',').map(s=>s.trim().replace(/\/$/,'')).filter(Boolean);

export function siteOrigins(env:SiteEnv):SiteOrigins{
 const partner=list(env.PARTNER_ORIGIN),admin=list(env.ADMIN_ORIGIN);
 const tourist=list(env.APP_ORIGINS||DEFAULT_TOURIST).filter(o=>!partner.includes(o)&&!admin.includes(o));
 return {tourist:tourist.length?tourist:[DEFAULT_TOURIST],partner,admin};
}

export function siteForOrigin(origin:string,sites:SiteOrigins):SiteMode{
 if(!sites.partner.length&&!sites.admin.length)return 'all';
 if(sites.partner.includes(origin))return 'partner';
 if(sites.admin.includes(origin))return 'admin';
 if(sites.tourist.includes(origin))return 'tourist';
 return 'all';
}

/** Registrable part of a host name: "partner.cityguidetr.com" -> "cityguidetr.com", "x.y.workers.dev" -> "workers.dev". */
function baseDomain(origin:string){
 try{return new URL(origin).hostname.split('.').slice(-2).join('.')}catch{return ''}
}
/** The address of another site on the same domain as the current request (so cityguidetr.com links stay on cityguidetr.com). */
export function siteAddress(candidates:string[],requestOrigin:string){
 const base=baseDomain(requestOrigin);
 return candidates.find(o=>baseDomain(o)===base)||candidates[0];
}
/** "www." addresses redirect to the bare domain when that domain is one of the tourist addresses. */
export function canonicalRedirect(url:URL,sites:SiteOrigins):string|null{
 if(!url.hostname.startsWith('www.'))return null;
 const bare=url.protocol+'//'+url.host.slice(4);
 return sites.tourist.includes(bare)?bare+url.pathname+url.search:null;
}

/** Which app surface a path belongs to, or null for shared pages (sign-in, privacy, ...). */
function surfaceOf(pathname:string):Site|null{
 const first=pathname.split('/')[1]||'';
 return first==='tourist'||first==='partner'||first==='admin'?first:null;
}

export type SiteDecision={redirect:string}|{status:number;error:string}|null;

/**
 * Keeps each address to its own part of the app:
 *  - tourist site: partner pages move to the partner site; admin pages are not shown here.
 *  - partner site: opens on /partner; tourist pages go back to the tourist site; no admin pages.
 *  - admin site: opens on /admin; tourist pages go to the tourist site; no partner pages.
 * API calls that ask for another site's data (?surface=...) are refused.
 */
export function routeForSite(site:SiteMode,url:URL,sites:SiteOrigins):SiteDecision{
 if(site==='all')return null;
 const path=url.pathname,query=url.search;
 if(path.startsWith('/api/')){
  const surface=url.searchParams.get('surface');
  if(surface&&surface!==site)return {status:403,error:'forbidden'};
  return null;
 }
 const surface=surfaceOf(path);
 if(site==='tourist'){
  if(surface==='partner'&&sites.partner.length)return {redirect:siteAddress(sites.partner,url.origin)+path+query};
  if(surface==='admin'&&sites.admin.length)return {redirect:'/tourist'};
  return null;
 }
 // Partner and admin sites
 if(path==='/'||path==='')return {redirect:'/'+site};
 if(path==='/signin'&&!url.searchParams.has('return_to')){
  const next=new URLSearchParams(url.searchParams);next.set('return_to','/'+site);
  return {redirect:'/signin?'+next.toString()};
 }
 // Hotel pages and table menus are for travellers.
 if(surface==='tourist'||/^\/[hm]\//.test(path))return {redirect:siteAddress(sites.tourist,url.origin)+path+query};
 if(surface&&surface!==site)return {redirect:'/'+site};
 return null;
}
