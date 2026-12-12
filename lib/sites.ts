/**
 * One codebase, three web addresses:
 *  - tourist site (the main worker, also used by the Android app),
 *  - partner site and admin site (small proxy workers that forward to the main worker
 *    through a Cloudflare service binding, so the browser keeps their own address).
 * The main worker decides which part of the app to serve from the request's origin.
 * Without PARTNER_ORIGIN / ADMIN_ORIGIN everything is served from one address (local dev).
 */
export type Site='tourist'|'partner'|'admin';
export type SiteMode=Site|'all';
type SiteEnv={APP_ORIGINS?:string;PARTNER_ORIGIN?:string;ADMIN_ORIGIN?:string};
export type SiteOrigins={tourist:string;partner?:string;admin?:string};

const DEFAULT_TOURIST='https://city-guide-istanbul.nncdecdgc.workers.dev';

export function siteOrigins(env:SiteEnv):SiteOrigins{
 const first=(env.APP_ORIGINS||DEFAULT_TOURIST).split(',').map(s=>s.trim()).filter(Boolean)[0]||DEFAULT_TOURIST;
 return {tourist:first,partner:env.PARTNER_ORIGIN?.trim()||undefined,admin:env.ADMIN_ORIGIN?.trim()||undefined};
}

export function siteForOrigin(origin:string,sites:SiteOrigins):SiteMode{
 if(!sites.partner&&!sites.admin)return 'all';
 if(origin===sites.partner)return 'partner';
 if(origin===sites.admin)return 'admin';
 if(origin===sites.tourist)return 'tourist';
 return 'all';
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
  if(surface==='partner'&&sites.partner)return {redirect:sites.partner+path+query};
  if(surface==='admin'&&sites.admin)return {redirect:'/tourist'};
  return null;
 }
 // Partner and admin sites
 if(path==='/'||path==='')return {redirect:'/'+site};
 if(path==='/signin'&&!url.searchParams.has('return_to')){
  const next=new URLSearchParams(url.searchParams);next.set('return_to','/'+site);
  return {redirect:'/signin?'+next.toString()};
 }
 if(surface==='tourist')return {redirect:sites.tourist+path+query};
 if(surface&&surface!==site)return {redirect:'/'+site};
 return null;
}
