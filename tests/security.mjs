import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {prepareInvestorHtml} from '../lib/investor-html.mjs';
const require=createRequire(import.meta.url);
const {Miniflare,convertV4MiniflareOptions}=createRequire(require.resolve('wrangler/package.json'))('miniflare');
const config=JSON.parse(await readFile('dist/server/wrangler.json','utf8'));
const root=path.resolve('dist/server');
const modules=['index.js',...(await readdir(root,{recursive:true})).filter(f=>/\.(m?js)$/.test(f)&&f!=='index.js')].map(f=>({type:'ESModule',path:path.join(root,f)}));
const uid={tourist:'11111111-1111-4111-8111-111111111111',other:'22222222-2222-4222-8222-222222222222',partner:'33333333-3333-4333-8333-333333333333',admin:'44444444-4444-4444-8444-444444444444',admin2:'99999999-9999-4999-8999-999999999999',muzaffer:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'};
const factorId='55555555-5555-4555-8555-555555555555';
const uploadId='66666666-6666-4666-8666-666666666666';
const bookingId='77777777-7777-4777-8777-777777777777';
const reviewId='88888888-8888-4888-8888-888888888888';
const profiles=Object.entries(uid).map(([name,id])=>{
 const email=name==='admin'?'nncdecdgc@gmail.com':name==='admin2'?'sayitatas63@gmail.com':name==='muzaffer'?'muzafferenesipci@gmail.com':name+'@example.invalid';
 const role=name==='partner'||name==='muzaffer'?'partner':'tourist';
 return {id,email,role,payload:{id,name,email,role,phone:'',homeAddress:'',language:'tr'}};
});
const venue={id:'public-venue',ownerId:uid.partner,name:'Test venue',category:'restaurants',subcategory:'',status:'published',version:1,city:'İstanbul',district:'',address:'',description:{tr:'',en:'',ru:''},lat:41,lng:29,image:'',gallery:[],services:[],phone:'',website:'',open:'09:00',close:'22:00',price:10,currency:'TRY',bookingType:'table',capacity:4,alcohol:false,discount:0,isDemo:true};
// Use a real model category to preserve compatibility with the application's catalog.
const model=await readFile('lib/model.ts','utf8');
venue.category=model.match(/export const categories\s*=\s*\[\s*['"]([^'"]+)/)?.[1]||'restaurants';
const tables={cg_notifications:[],cg_cities:[],cg_categories:[],cg_partner_requests:[],cg_users:profiles,cg_meta:[{key:'seed_v1'}],cg_venues:[{id:venue.id,owner_id:uid.partner,status:'published',version:1,payload:venue},{id:'private-venue',owner_id:uid.other,status:'draft',version:1,payload:{...venue,id:'private-venue',ownerId:uid.other,status:'draft'}}],cg_bookings:[{id:bookingId,user_id:uid.other,venue_id:venue.id,status:'confirmed',payload:{id:bookingId,userId:uid.other,venueId:venue.id,status:'confirmed'}}],cg_favorites:[],cg_reviews:[{id:reviewId,user_id:uid.other,venue_id:venue.id,status:'published',version:1,payload:{id:reviewId,userId:uid.other,bookingId,venueId:venue.id,author:'Guest',text:'Test',rating:5}}],cg_feedback:[],cg_uploads:[{id:uploadId,user_id:uid.other,key:'photos/'+uploadId,content_type:'image/png'}],cg_ai_conversations:[],cg_private_investor_assets:[{
 id:'investor_page',
 content_gzip_base64:'H4sIAAAAAAAC/7NRTMlPLqksSFXIKMnNsbOBkqmJKXY2uakliQp5ibmptkpF+Un5JcVKCsn5eSWpeSW2Snn5mXkpqRVKdjb6EMVJ+SmVdp5+Ya7BIf5B8QFBnmGOIa7xbp4RIaFBrvHO/n4hrn4hNvpgZUA9IGsAgjj1GXwAAAA='
}]};
let providerCalls=0,revoked=false,failContext=false,denyLogin=false,failUnenroll=false,ip=0;
const factors={tourist:null,other:null,partner:null,admin:null,admin2:null,muzaffer:null};
const account=token=>token.replace(/-weak$/,'');
function identity(token){const base=token.replace(/-weak$/,'');return profiles.find(p=>p.id===uid[base])}
function matches(row,search){for(const [key,value]of search){
 if(['select','limit','order','on_conflict'].includes(key))continue;
 if(key==='or'){
  const terms=[...value.matchAll(/(\w+)\.eq\.([^,()]+)|(\w+)\.in\.\(([^)]+)\)|(\w+)\.is\.null/g)];
  if(!terms.some(m=>m[1]?String(row[m[1]])===m[2]:m[3]?m[4].split(',').includes(String(row[m[3]])):row[m[5]]==null))return false;
 }else if(value==='is.null'&&row[key]!=null)return false;
 else if(value.startsWith('eq.')&&String(row[key])!==value.slice(3))return false;
 else if(value.startsWith('in.')&&!value.slice(4,-1).split(',').includes(String(row[key])))return false;
}return true}
// Gemini double: remembers what it was asked and answers with geminiReply.
let geminiReply=null,geminiAsked=[];
const hotelHits=[];
const outbound=async req=>{
 const u=new URL(req.url);
 if(u.hostname==='generativelanguage.googleapis.com'){const body=await req.json();geminiAsked.push(body);return typeof geminiReply==='function'?geminiReply(body):Response.json({candidates:[{content:{parts:[{text:JSON.stringify(geminiReply)}]}}]})}
 if(u.hostname!=='qfohfbuwnpjcbhmyosaf.supabase.co')return new Response('Unexpected upstream',{status:502});
 providerCalls++;
 const token=(req.headers.get('authorization')||'').replace('Bearer ','');const who=identity(token);
 if(u.pathname==='/auth/v1/user')return who?Response.json({id:who.id,email:who.email,email_confirmed_at:'2026-01-01',user_metadata:{role:'admin',name:'Verified user'},factors:factors[account(token)]?[{id:factorId,factor_type:'totp',status:factors[account(token)]}]:[]}):Response.json({error:'bad_token'},{status:401});
 if(u.pathname==='/rest/v1/rpc/cg_session_context')return failContext?new Response('',{status:503}):Response.json({active:!!who&&!revoked,requires_mfa:factors[account(token)]==='verified',aal:token.endsWith('-weak')||factors[account(token)]!=='verified'?'aal1':'aal2'});
 if(u.pathname==='/rest/v1/rpc/cg_can_access_investor_page')return Response.json(!!who&&['nncdecdgc@gmail.com','sayitatas63@gmail.com','muzafferenesipci@gmail.com'].includes(who.email.toLowerCase()));
 if(u.pathname==='/auth/v1/token'||u.pathname==='/auth/v1/signup'){
  if(denyLogin)return Response.json({error:'credentials'},{status:400});
  return Response.json({access_token:'tourist',refresh_token:'refresh-fixture',expires_in:3600,user:{email_confirmed_at:'2026-01-01'}});
 }
 if(u.pathname==='/auth/v1/logout'){if(u.searchParams.get('scope')!=='local')revoked=true;return new Response(null,{status:204})}
 if(u.pathname==='/auth/v1/factors'&&req.method==='POST'){factors[account(token)]='unverified';return Response.json({id:factorId,totp:{qr_code:'<svg/>',secret:'FIXTUREONLY'}})}
 if(u.pathname===`/auth/v1/factors/${factorId}/challenge`)return Response.json({id:'challenge-fixture'});
 if(u.pathname===`/auth/v1/factors/${factorId}/verify`){const d=await req.json();if(d.code!=='123456')return Response.json({error:'wrong_code'},{status:400});factors[account(token)]='verified';return Response.json({access_token:account(token),refresh_token:'new-refresh-fixture',expires_in:3600})}
 if(u.pathname===`/auth/v1/factors/${factorId}`&&req.method==='DELETE'){if(failUnenroll)return Response.json({error:'provider_failure'},{status:400});if(factors[account(token)]==='verified'&&token.endsWith('-weak'))return Response.json({error:'aal2_required'},{status:403});factors[account(token)]=null;return new Response(null,{status:204})}
 if(u.pathname==='/rest/v1/rpc/cg_hotel_hit'&&tables.cg_hotels){const p=await req.json(),hotel=tables.cg_hotels.find(x=>x.code===p.p_code&&x.active);if(hotel)hotelHits.push({hotel_id:hotel.id,event:p.p_event,lang:p.p_lang,n:1});return Response.json(!!hotel)}
 if(u.pathname==='/rest/v1/rpc/cg_hotel_summary'&&tables.cg_hotels)return Response.json(hotelHits);
 if(u.pathname.startsWith('/rest/v1/')){
  const name=u.pathname.split('/').at(-1),data=tables[name];if(!data)return Response.json({code:'PGRST205',message:'Could not find the table'},{status:404});
  if(req.method==='GET')return Response.json(data.filter(row=>matches(row,u.searchParams)));
  if(req.method==='PATCH'){const patch=await req.json(),rows=data.filter(row=>matches(row,u.searchParams));rows.forEach(row=>Object.assign(row,patch));return Response.json(rows)}
  if(req.method==='POST'){const rows=await req.json();data.push(...rows);return Response.json(rows)}
  if(req.method==='DELETE'){const rows=data.filter(row=>matches(row,u.searchParams));tables[name]=data.filter(row=>!rows.includes(row));return Response.json(rows)}
 }
 return new Response('Unexpected upstream',{status:500});
};
const mf=new Miniflare(convertV4MiniflareOptions({modules,modulesRoot:root,compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags,bindings:{...config.vars,SUPABASE_SECRET_KEY:'sb_secret_test_fixture',GEMINI_API_KEY:'test-fixture'},ratelimits:Object.fromEntries(config.ratelimits.map(({name,...rest})=>[name,rest])),outboundService:outbound}));
const origin='https://city-guide-istanbul.nncdecdgc.workers.dev';
const partnerOrigin='https://city-guide-partner.nncdecdgc.workers.dev',adminOrigin='https://city-guide-admin.nncdecdgc.workers.dev';
// Partner and admin pages and data live on their own addresses (lib/sites.ts).
const originFor=url=>/^\/admin(\/|\?|#|$)|[?&]surface=admin(&|$)/.test(url)?adminOrigin:/^\/partner(\/|\?|#|$)|[?&]surface=partner(&|$)/.test(url)?partnerOrigin:origin;
const cookie=who=>who?{'Cookie':'__Host-cg_access_token='+who}:{};
async function request(url,who,body,extra={}){
 const method=body===undefined?'GET':'POST';
 const base=extra.origin||originFor(url);
 return mf.dispatchFetch(base+url,{method,redirect:'manual',headers:{...cookie(who),'cf-connecting-ip':'192.0.'+Math.floor(++ip/250)+'.'+ip%250,...(body===undefined?{}:{Origin:base,'Content-Type':'application/json'}),...extra.headers},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)}),...Object.fromEntries(Object.entries(extra).filter(([k])=>k!=='headers'))});
}
let checks=0;
async function check(name,fn){await fn();checks++;console.log('PASS '+name)}
async function status(url,who,body,expected,extra){const r=await request(url,who,body,extra);assert.equal(r.status,expected,await r.clone().text());return r}
const action=(action,data,who='tourist')=>request('/api/action',who,{action,data});
try{
 await check('investor language controls receive CSP nonces and default to Turkish with English second',async()=>{
  const source=`<!doctype html><html lang="ru"><head></head><body>
    <div class="lang-switch" role="group" aria-label="Language switcher">
      <button class="lang-btn active" data-lang="ru" onclick="setLang('ru')">RU</button>
      <button class="lang-btn" data-lang="tr" onclick="setLang('tr')">TR</button>
      <button class="lang-btn" data-lang="en" onclick="setLang('en')">EN</button>
    </div>
    <script>
const T={ru:{},tr:{},en:{}};
let lang = 'ru';
function setLang(l) {
  lang = l;
  document.documentElement.lang = l;
}
// INIT
setLang('ru');
    </script>
    <script src="/assets/external.js"></script>
  </body></html>`;
  const prepared=prepareInvestorHtml(source,'testNonce123');
  assert.ok(prepared.includes('<html lang="tr">'));
  assert.ok(prepared.includes('<script nonce="testNonce123">'));
  assert.ok(prepared.includes('<script src="/assets/external.js"></script>'));
  assert.ok(prepared.includes("let lang = 'tr';"));
  assert.ok(prepared.includes('localStorage.setItem("city-guide-investor-language", l)'));
  assert.ok(prepared.includes('let initialLanguage = "tr";'));
  assert.ok(prepared.includes('setLang(initialLanguage);'));
  assert.ok(prepared.indexOf('data-lang="tr"')<prepared.indexOf('data-lang="en"'));
  assert.ok(prepared.indexOf('data-lang="en"')<prepared.indexOf('data-lang="ru"'));
  assert.ok(prepared.includes('data-lang="tr" onclick="setLang(\'tr\')">TR'));
 });
 await check('anonymous investor requests are redirected to sign-in and legacy password cookies are cleared',async()=>{
  const r=await mf.dispatchFetch(origin+'/investors/index.html',{
   headers:{Cookie:'__Host-cityguide_investor=legacy-session-token'},redirect:'manual'
  });
  assert.equal(r.status,302);
  assert.equal(r.headers.get('location'),'/signin?return_to=%2Finvestors%2Findex.html');
  assert.match(r.headers.get('set-cookie')||'',/__Host-cityguide_investor=;.*Max-Age=0/);
  assert.doesNotMatch(await r.text(),/INVESTOR_PRIVATE_FIXTURE_CONTENT|name="password"/);
 });
 await check('an existing refresh session is sent through the normal refresh route',async()=>{
  const r=await mf.dispatchFetch(origin+'/investors/index.html',{
   headers:{Cookie:'__Host-cg_refresh_token=refresh-fixture'},redirect:'manual'
  });
  assert.equal(r.status,302);
  assert.equal(r.headers.get('location'),'/api/auth/refresh?return_to=%2Finvestors%2Findex.html');
 });
 await check('a signed-in tourist or partner without admin authorization receives 403',async()=>{
  const r=await request('/investors/index.html','partner');
  assert.equal(r.status,403);
  const html=await r.text();
  assert.match(html,/Administrator access only/);
  assert.doesNotMatch(html,/INVESTOR_PRIVATE_FIXTURE_CONTENT/);
 });
 await check('the first existing administrator can open the private investor page',async()=>{
  const r=await request('/investors/index.html','admin');
  assert.equal(r.status,200);
  assert.match(await r.text(),/INVESTOR_PRIVATE_FIXTURE_CONTENT/);
  assert.match(r.headers.get('cache-control')||'',/no-store/);
  assert.match(r.headers.get('x-robots-tag')||'',/noindex/);
  assert.equal(r.headers.get('x-frame-options'),'SAMEORIGIN');
 });
 await check('the second existing administrator can open the private investor page',async()=>{
  const r=await request('/investors/index.html','admin2');
  assert.equal(r.status,200);
  assert.match(await r.text(),/INVESTOR_PRIVATE_FIXTURE_CONTENT/);
 });
 await check('Muzaffer is granted investor access by verified email even though his stored account role is partner',async()=>{
  const r=await request('/investors/index.html','muzaffer');
  assert.equal(r.status,200);
  assert.match(await r.text(),/INVESTOR_PRIVATE_FIXTURE_CONTENT/);
  assert.equal(profiles.find(p=>p.id===uid.muzaffer)?.role,'partner');
 });
 await check('a user who opted into MFA must complete AAL2 before viewing the investor page',async()=>{
  factors.muzaffer='verified';
  const r=await request('/investors/index.html','muzaffer-weak');
  assert.equal(r.status,302);
  assert.equal(r.headers.get('location'),'/security?return_to=%2Finvestors%2Findex.html');
  factors.muzaffer=null;
 });
 await check('the former password form cannot be used to access the investor page',async()=>{
  const r=await mf.dispatchFetch(origin+'/investors/index.html',{
   method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','cf-connecting-ip':'198.51.100.10'},
   body:'password=4531278',redirect:'manual'
  });
  assert.equal(r.status,405);
  assert.doesNotMatch(await r.text(),/name="password"|INVESTOR_PRIVATE_FIXTURE_CONTENT/);
 });
 await check('sign-in renders with fresh CSP nonce',async()=>{const a=await request('/signin'),b=await request('/signin');assert.equal(a.status,200);const csp=a.headers.get('content-security-policy');assert.match(csp,/nonce-/);assert.doesNotMatch(csp,/script-src[^;]*unsafe-inline/);assert.notEqual(csp,b.headers.get('content-security-policy'));const nonce=csp.match(/nonce-([^']+)/)[1],html=await a.text();for(const tag of html.matchAll(/<script\b[^>]*>/g))assert.ok(tag[0].includes(nonce));});
 for(const [name,value]of Object.entries({'x-frame-options':'DENY','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','cross-origin-resource-policy':'same-origin'}))await check('header '+name,async()=>assert.equal((await request('/signin')).headers.get(name),value));
 await check('visitors without an account get the tourist preview page',async()=>{const r=await request('/tourist');assert.equal(r.status,200);assert.match(r.headers.get('cache-control')||'',/no-store|private/)});
 await check('visitors without an account get the partner preview page',async()=>{const r=await request('/partner',undefined,undefined,{origin:partnerOrigin});assert.equal(r.status,200)});
 await check('preview gets no real data',()=>status('/api/state?surface=tourist',undefined,undefined,401));
 await check('preview weather only for province centres',async()=>{await status('/api/weather?lat=40.5&lon=30.5',undefined,undefined,401);const r=await request('/api/weather?lat=41.0082&lon=28.9784');assert.notEqual(r.status,401)});
 await check('exchange rates are public',async()=>assert.notEqual((await request('/api/rates')).status,401));
 await check('errors are private and not cached',async()=>{const r=await request('/api/state');assert.equal(r.status,401);assert.match(r.headers.get('cache-control'),/no-store/)});
 for(const route of ['/api/action','/api/auth/session','/api/upload','/api/auth/mfa']){
  await check('reject missing Origin '+route,()=>status(route,'tourist',{},403,{headers:{Origin:''}}));
  await check('reject cross-origin '+route,()=>status(route,'tourist',{},403,{headers:{Origin:'https://attacker.invalid'}}));
  await check('reject same-site cross-origin metadata '+route,()=>status(route,'tourist',{},403,{headers:{'Sec-Fetch-Site':'same-site'}}));
 }
 await check('forged identity headers do not authenticate',()=>status('/api/state',undefined,undefined,401,{headers:{'oai-authenticated-user-email':'nncdecdgc@gmail.com','x-user-id':uid.admin}}));
 await check('invalid token fails closed',()=>status('/api/state','invalid',undefined,401));
 await check('assistant refreshes expired access token from its HTTP-only refresh cookie',async()=>{
  const r=await request('/api/assistant','expired',undefined,{headers:{Cookie:'__Host-cg_access_token=expired; __Host-cg_refresh_token=refresh-fixture'}});
  assert.equal(r.status,200,await r.clone().text());
  assert.deepEqual((await r.json()).messages,[]);
  const cookies=r.headers.getSetCookie().filter(x=>x.startsWith('__Host-cg_'));
  assert.equal(cookies.length,2);
  assert.ok(cookies.some(x=>x.startsWith('__Host-cg_access_token=')&&x.includes('Max-Age=3600')));
  assert.ok(cookies.some(x=>x.startsWith('__Host-cg_refresh_token=')&&x.includes('Max-Age=2592000')));
 });
 const ask=(who,data)=>request('/api/partner-assistant',who,{message:'Menüye lahmacun ekle 120',venueId:venue.id,lang:'tr',...data},{origin:partnerOrigin});
 await check('partner assistant is closed to visitors and travellers',async()=>{assert.equal((await ask(undefined,{})).status,401);assert.equal((await ask('tourist',{})).status,403);assert.equal(geminiAsked.length,0)});
 await check('partner assistant never opens another business, even for an admin',async()=>{assert.equal((await ask('partner',{venueId:'private-venue'})).status,404);assert.equal((await ask('admin',{})).status,404);assert.equal(geminiAsked.length,0)});
 await check('partner assistant returns a proposal and saves nothing',async()=>{
  const before=JSON.stringify(tables.cg_venues);
  geminiReply={reply:'Hazırladım.',ops:[{op:'menuAdd',text:{tr:'Lahmacun'},price:120},{op:'set',field:'ownerId',value:uid.other}]};
  const r=await ask('partner',{});assert.equal(r.status,200,await r.clone().text());const d=await r.json();
  assert.equal(d.proposal.venueId,venue.id);assert.equal(d.proposal.ops.length,1);assert.equal(d.dropped,1);
  assert.equal(JSON.stringify(tables.cg_venues),before);assert.doesNotMatch(JSON.stringify(geminiAsked),/private-venue/);
 });
 await check('partner assistant still answers when the provider refuses the answer schema',async()=>{
  geminiReply=body=>body.generationConfig.responseFormat?Response.json({error:{code:400}},{status:400}):Response.json({candidates:[{content:{parts:[{text:'```json\n{"reply":"Merhaba"}\n```'}]}}]});
  const r=await ask('partner',{});assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).reply,'Merhaba');
  geminiReply=()=>new Response('',{status:500});assert.equal((await ask('partner',{})).status,503);
 });
 await check('partner assistant refuses oversized and foreign input',async()=>{assert.equal((await ask('partner',{message:'a'.repeat(3001)})).status,400);assert.equal((await ask('partner',{photos:['https://attacker.invalid/x.png']})).status,400)});
 await check('revoked session fails closed',async()=>{revoked=true;await status('/api/state','tourist',undefined,401);revoked=false});
 await check('session verification outage fails closed',async()=>{failContext=true;await status('/api/state','tourist',undefined,401);failContext=false});
 for(const who of ['admin','partner'])await check('MFA off by default for '+who,()=>status('/api/state?surface='+who,who+'-weak',undefined,200));
 await check('admin page accepts password session before opt-in',()=>status('/admin','admin-weak',undefined,200));
 await check('settings show MFA disabled before opt-in',async()=>{const r=await status('/api/auth/mfa','admin-weak',undefined,200);assert.equal((await r.json()).enabled,false)});
 factors.admin='verified';factors.partner='verified';
 for(const who of ['admin-weak','partner-weak'])await check('opted-in MFA required '+who,()=>status('/api/state',who,undefined,403));
 await check('opted-in account redirects to MFA',async()=>{const r=await request('/admin','admin-weak');assert.equal(r.status,307);assert.match(r.headers.get('location'),/security/)});
 await check('tourist cannot access admin state',()=>status('/api/state?surface=admin','tourist',undefined,403));
 await check('visitor on the partner site sees only their own application',async()=>{const r=await status('/api/state?surface=partner','tourist',undefined,200),d=await r.json();assert.deepEqual(d.venues,[]);assert.deepEqual(d.bookings,[]);assert.equal(d.users,undefined);assert.equal(d.partnerRequests,undefined);assert.equal(d.partnerRequest,null)});
 await check('tourist state isolates bookings and strips review identifiers',async()=>{const r=await status('/api/state?surface=tourist','tourist',undefined,200),d=await r.json();assert.equal(d.user.role,'tourist');assert.equal(d.bookings.length,0);assert.equal(d.users,undefined);assert.ok(!d.venues.some(v=>v.status==='draft'));if(d.reviews.length){assert.equal(d.reviews[0].bookingId,'');assert.equal(d.reviews[0].userId,'')}});
 await check('partner cannot read another profile directory',async()=>{const r=await status('/api/state?surface=partner','partner',undefined,200),d=await r.json();assert.equal(d.users,undefined);assert.ok(d.venues.every(v=>v.status==='published'||v.ownerId===uid.partner))});
 await check('verified admin can read admin state',()=>status('/api/state?surface=admin','admin',undefined,200));
 for(const act of ['userRole','venueStatus','feedbackStatus'])await check('tourist cannot execute '+act,async()=>assert.equal((await action(act,{})).status,403));
 await check('tourist cannot cancel another booking',async()=>assert.equal((await action('bookingStatus',{id:bookingId,status:'cancelled'})).status,403));
 await check('profile cannot change email or role',async()=>{const r=await action('profile',{name:'New name',phone:'',language:'tr',homeAddress:'',role:'admin',email:'nncdecdgc@gmail.com'});assert.equal(r.status,200);const d=await r.json();assert.equal(d.state.user.role,'tourist');assert.equal(d.state.user.email,'tourist@example.invalid')});
 await check('map route serves only the manifest and dated tile archives',async()=>{
  for(const path of ['/map/','/map/secret.json','/map/manifest.json.bak','/map/../wrangler.json','/map/turkey.pmtiles','/map/videos/x.mp4'])
   assert.equal((await request(path)).status,404,path);
 });
 await check('map tile route accepts only dated archives and valid tile numbers',async()=>{
  for(const path of ['/map/tiles/turkey/1/0/0.mvt','/map/tiles/istanbul-20261216/16/0/0.mvt','/map/tiles/istanbul-20261216/2/4/0.mvt',
   '/map/tiles/istanbul-20261216/2/0/0.png','/map/tiles/../manifest.json','/map/tiles/istanbul-20261216/a/0/0.mvt'])
   assert.equal((await request(path)).status,404,path);
 });
 await check('map tile route is read-only',()=>status('/map/tiles/istanbul-20261216/1/0/0.mvt',undefined,{},405));
 await check('map route is read-only',()=>status('/map/manifest.json',undefined,{},405));
 await check('private media is denied',()=>status('/api/media/'+uploadId,'tourist',undefined,403));
 await check('invalid media UUID rejected',()=>status('/api/media/not-a-uuid','admin',undefined,404));
 await check('a tourist upload must be a real image',()=>status('/api/upload','tourist','bad',400,{headers:{'Content-Type':'multipart/form-data; boundary=x'}}));
 await check('malformed image denied',()=>status('/api/upload','partner','bad',400,{headers:{'Content-Type':'multipart/form-data; boundary=x'}}));
 await check('JSON content type required',()=>status('/api/auth/session',undefined,'{}',415,{headers:{'Content-Type':'text/plain'}}));
 for(const body of ['null','[]','{"action":"signin","email":{}}','{'])await check('malformed auth JSON '+body,()=>status('/api/auth/session',undefined,body,400));
 await check('oversized auth body rejected before provider',async()=>{const before=providerCalls;await status('/api/auth/session',undefined,'x'.repeat(17000),413);assert.equal(providerCalls,before)});
 await check('short signup password rejected',()=>status('/api/auth/session',undefined,{action:'signup',email:'a@example.invalid',password:'12345678'},400));
 await check('login cookies are host-bound, secure and HttpOnly',async()=>{const r=await status('/api/auth/session',undefined,{action:'signin',email:'a@example.invalid',password:'fixture-password',returnTo:'https://attacker.invalid'},200);const set=r.headers.getSetCookie().filter(x=>x.startsWith('__Host-'));assert.equal(set.length,2);for(const c of set){assert.match(c,/Secure/i);assert.match(c,/HttpOnly/i);assert.match(c,/SameSite=Lax/i);assert.match(c,/Path=\//i);assert.doesNotMatch(c,/Domain=/i)}assert.equal((await r.json()).next,'/tourist')});
 await check('OAuth uses PKCE and no-store',async()=>{const r=await request('/api/auth/google?return_to=https://attacker.invalid');assert.equal(r.status,307);assert.match(r.headers.get('location'),/code_challenge=/);assert.match(r.headers.get('location'),/code_challenge_method=s256/);assert.match(r.headers.get('cache-control'),/no-store/)});
 await check('OAuth invalid flow fails before token exchange',async()=>{const before=providerCalls,r=await request('/api/auth/google/callback?flow=wrong&code=fake');assert.match(r.headers.get('location'),/invalid_flow/);assert.equal(providerCalls,before)});
 await check('cross-site refresh denied',()=>status('/api/auth/refresh','tourist',undefined,403,{headers:{'Sec-Fetch-Site':'cross-site'}}));
 await check('MFA enroll reachable at AAL1',async()=>{const r=await status('/api/auth/mfa','tourist-weak',{action:'enroll'},200);assert.equal((await r.json()).id,factorId);assert.match(r.headers.get('cache-control'),/no-store/)});
 await check('MFA cannot verify another factor',()=>status('/api/auth/mfa','tourist-weak',{action:'verify',factorId:uploadId,code:'123456'},403));
 await check('MFA wrong code rejected',()=>status('/api/auth/mfa','tourist-weak',{action:'verify',factorId,code:'000000'},400));
 await check('MFA verification rotates secure session cookies',async()=>{const r=await status('/api/auth/mfa','tourist-weak',{action:'verify',factorId,code:'123456',returnTo:'/admin'},200);assert.equal((await r.json()).next,'/admin');assert.ok(r.headers.getSetCookie().some(c=>c.startsWith('__Host-cg_access_token=tourist')))});
 await check('MFA is enabled only after code verification',async()=>{const r=await status('/api/auth/mfa','tourist',undefined,200);assert.equal((await r.json()).enabled,true)});
 await check('password session cannot replace a verified factor',()=>status('/api/auth/mfa','partner-weak',{action:'enroll'},409));
 await check('disable requires a code',()=>status('/api/auth/mfa','admin',{action:'disable',factorId},400));
 await check('cannot disable another factor',()=>status('/api/auth/mfa','partner',{action:'disable',factorId:uploadId,code:'123456'},403));
 await check('wrong disable code preserves MFA',async()=>{await status('/api/auth/mfa','partner',{action:'disable',factorId,code:'000000'},400);assert.equal(factors.partner,'verified')});
 await check('disable verifies fresh code, unenrolls and clears cookies',async()=>{const r=await status('/api/auth/mfa','partner-weak',{action:'disable',factorId,code:'123456',returnTo:'/partner#settings'},200);assert.equal(factors.partner,null);assert.equal((await r.json()).next,'/signin?return_to=%2Fpartner%23settings');assert.match(r.headers.get('set-cookie'),/Max-Age=0/i)});
 await check('partner password session works after voluntary disable',()=>status('/api/state?surface=partner','partner-weak',undefined,200));
 await check('unenrollment failure preserves the enabled factor',async()=>{failUnenroll=true;await status('/api/auth/mfa','tourist',{action:'disable',factorId,code:'123456'},400);assert.equal(factors.tourist,'verified');failUnenroll=false});
 await check('voluntary disable can be retried safely',async()=>{await status('/api/auth/mfa','tourist',{action:'disable',factorId,code:'123456'},200);assert.equal(factors.tourist,null)});
 await check('unverified setup does not force MFA',async()=>{await status('/api/auth/mfa','other-weak',{action:'enroll'},200);const r=await status('/api/auth/mfa','other-weak',undefined,200);assert.equal((await r.json()).enabled,false);await status('/api/state','other-weak',undefined,200)});
 await check('account login throttle applies across IPs',async()=>{denyLogin=true;let r;for(let i=0;i<12;i++)r=await request('/api/auth/session',undefined,{action:'signin',email:'throttle@example.invalid',password:'fixture-password'});assert.equal(r.status,429);assert.equal(r.headers.get('retry-after'),'60');denyLogin=false});
 await check('IP throttle returns 429',async()=>{let r;for(let i=0;i<35;i++)r=await request('/api/auth/google',undefined,undefined,{headers:{'cf-connecting-ip':'198.51.100.9'}});assert.equal(r.status,429)});
 await check('logout revokes provider and clears cookies',async()=>{const r=await status('/api/auth/session','tourist',{action:'signout'},200);assert.equal((await r.json()).revoked,true);assert.equal(revoked,true);assert.match(r.headers.get('set-cookie'),/Max-Age=0/i)});
 await check('tourist address sends partner pages to the partner address',async()=>{const r=await request('/partner?x=1',undefined,undefined,{origin});assert.equal(r.status,302);assert.equal(r.headers.get('location'),partnerOrigin+'/partner?x=1')});
 await check('tourist address does not show admin pages',async()=>{const r=await request('/admin',undefined,undefined,{origin});assert.equal(r.status,302);assert.equal(r.headers.get('location'),'/tourist')});
 await check('tourist address refuses admin and partner data',async()=>{for(const s of ['admin','partner'])assert.equal((await request('/api/state?surface='+s,'admin',undefined,{origin})).status,403)});
 await check('partner address opens on the partner panel',async()=>{const r=await request('/',undefined,undefined,{origin:partnerOrigin});assert.equal(r.status,302);assert.equal(r.headers.get('location'),'/partner');assert.match(r.headers.get('x-robots-tag')||'',/noindex/)});
 await check('admin address opens on the admin panel',async()=>{const r=await request('/',undefined,undefined,{origin:adminOrigin});assert.equal(r.status,302);assert.equal(r.headers.get('location'),'/admin')});
 await check('partner sign-in returns to the partner panel',async()=>{const r=await request('/signin',undefined,undefined,{origin:partnerOrigin});assert.equal(r.status,302);assert.equal(r.headers.get('location'),'/signin?return_to=%2Fpartner')});
 await check('partner address hides admin pages and sends tourists back',async()=>{let r=await request('/admin',undefined,undefined,{origin:partnerOrigin});assert.equal(r.headers.get('location'),'/partner');r=await request('/tourist#home',undefined,undefined,{origin:partnerOrigin});assert.equal(r.headers.get('location'),origin+'/tourist')});
 await check('admin address refuses partner data',async()=>assert.equal((await request('/api/state?surface=partner','admin',undefined,{origin:adminOrigin})).status,403));
 await check('unknown address is refused',async()=>assert.equal((await request('/signin',undefined,undefined,{origin:'https://evil.example'})).status,421));
 const own='https://cityguidetr.com',ownPartner='https://partner.cityguidetr.com',ownAdmin='https://admin.cityguidetr.com';
 await check('own domain: partner and admin addresses open their panels',async()=>{let r=await request('/',undefined,undefined,{origin:ownPartner});assert.equal(r.status,302);assert.equal(r.headers.get('location'),'/partner');r=await request('/',undefined,undefined,{origin:ownAdmin});assert.equal(r.headers.get('location'),'/admin')});
 await check('own domain: links between sites stay on cityguidetr.com',async()=>{let r=await request('/partner?x=1',undefined,undefined,{origin:own});assert.equal(r.headers.get('location'),ownPartner+'/partner?x=1');r=await request('/tourist',undefined,undefined,{origin:ownPartner});assert.equal(r.headers.get('location'),own+'/tourist')});
 await check('workers.dev: links between sites stay on workers.dev',async()=>{const r=await request('/tourist',undefined,undefined,{origin:partnerOrigin});assert.equal(r.headers.get('location'),origin+'/tourist')});
 await check('www address redirects to the bare domain',async()=>{const r=await request('/tourist?a=1',undefined,undefined,{origin:'https://www.cityguidetr.com'});assert.equal(r.status,301);assert.equal(r.headers.get('location'),own+'/tourist?a=1')});
 await check('own domain tourist address serves sign-in',async()=>assert.equal((await request('/signin',undefined,undefined,{origin:own})).status,200));
 revoked=false; // the logout check above revokes the shared fixture session
 const application={businessName:'Test Cafe',category:venue.category,district:'Kadıköy',phone:'+90 555 000 00 00',website:'',note:'Small family cafe'};
 const partnerAction=(act,data,who)=>request('/api/action',who,{action:act,data,surface:'partner'},{origin:partnerOrigin});
 await check('visitor sends a partner application from the partner site',async()=>assert.equal((await partnerAction('partnerRequest',application,'other')).status,200));
 await check('application rejects unsafe website addresses',async()=>assert.equal((await partnerAction('partnerRequest',{...application,website:'javascript:alert(1)'},'other')).status,400));
 await check('visitor sees their own application only',async()=>{let d=await (await status('/api/state?surface=partner','other',undefined,200,{origin:partnerOrigin})).json();assert.equal(d.partnerRequest.businessName,'Test Cafe');assert.equal(d.partnerRequest.status,'pending');d=await (await status('/api/state?surface=partner','tourist',undefined,200,{origin:partnerOrigin})).json();assert.equal(d.partnerRequest,null)});
 await check('visitor cannot run other partner actions',async()=>assert.equal((await partnerAction('saveVenue',{},'other')).status,403));
 await check('only admins decide on applications',async()=>{for(const who of ['other','partner'])assert.equal((await action('partnerDecision',{userId:uid.other,decision:'approve',note:'',version:1},who)).status,403)});
 await check('partners cannot apply again',async()=>assert.equal((await action('partnerRequest',application,'partner')).status,409));
 await check('admin sees applications with contact details',async()=>{const d=await (await status('/api/state?surface=admin','admin',undefined,200,{origin:adminOrigin})).json();const r=d.partnerRequests.find(x=>x.userId===uid.other);assert.equal(r.businessName,'Test Cafe');assert.equal(r.email,'other@example.invalid')});
 await check('stale decision is refused',async()=>assert.equal((await request('/api/action','admin',{action:'partnerDecision',data:{userId:uid.other,decision:'approve',note:'',version:99},surface:'admin'},{origin:adminOrigin})).status,409));
 await check('approval turns the visitor into a partner',async()=>{assert.equal((await request('/api/action','admin',{action:'partnerDecision',data:{userId:uid.other,decision:'approve',note:'Welcome',version:1},surface:'admin'},{origin:adminOrigin})).status,200);assert.equal(tables.cg_users.find(u=>u.id===uid.other).role,'partner');assert.equal(tables.cg_partner_requests.find(r=>r.user_id===uid.other).status,'approved')});
 // Cities, categories, sources and curated corrections (admin content tools)
 const adminAction=(act,data,who='admin')=>request('/api/action',who,{action:act,data,surface:'admin'},{origin:adminOrigin});
 const touristState=async()=>(await (await status('/api/state?surface=tourist','tourist',undefined,200)).json());
 const placeIn=(id,city,category,extra={})=>({id,owner_id:uid.partner,status:'published',version:1,payload:{...venue,id,city,category,ownerId:uid.partner,isDemo:false,...extra}});
 tables.cg_venues.push(placeIn('ankara-place','Ankara','restaurant'),placeIn('museum-place','İstanbul','museum'),
  {id:'guide-hidden',owner_id:'city-guide',status:'archived',version:1,payload:{...venue,id:'guide-hidden',ownerId:'city-guide',category:'history',status:'archived',guide:'place'}});
 await check('travellers get only live cities and the category settings',async()=>{const d=await touristState();assert.deepEqual(d.cities.map(c=>c.slug),['istanbul']);assert.equal(d.categoryConfig.length,13);assert.ok(d.cities.every(c=>c.note===''))});
 await check('places in cities that are not live stay hidden from travellers',async()=>{const d=await touristState();assert.ok(!d.venues.some(v=>v.id==='ankara-place'));assert.ok(d.venues.some(v=>v.id==='museum-place'))});
 await check('non-published guide places are reported as hidden, not sent as places',async()=>{const d=await touristState();assert.deepEqual(d.hiddenGuide,['florya-ataturk-sea-pavilion','guide-hidden']);assert.ok(!d.venues.some(v=>v.id==='guide-hidden'));assert.ok(!d.venues.some(v=>v.id==='florya-ataturk-sea-pavilion'))});
 await check('only admins change cities and categories',async()=>{
  for(const who of ['tourist','partner'])assert.equal((await action('saveCity',{slug:'ankara',status:'active',version:0,lat:39.9,lng:32.8,image:'',description:{},note:''},who)).status,403);
  assert.equal((await action('saveCategory',{key:'museum',enabled:false,version:0,labels:{},image:''},'partner')).status,403);
  assert.equal((await action('categoryOrder',{keys:[]},'partner')).status,403)});
 await check('unknown provinces and coordinates outside Türkiye are refused',async()=>{
  assert.equal((await adminAction('saveCity',{slug:'atlantis',status:'active',version:0,lat:39.9,lng:32.8,image:'',description:{},note:''})).status,400);
  assert.equal((await adminAction('saveCity',{slug:'ankara',status:'active',version:0,lat:51.5,lng:-0.1,image:'',description:{},note:''})).status,400);
  assert.equal((await adminAction('saveCity',{slug:'ankara',status:'active',version:0,lat:39.9,lng:32.8,image:'javascript:alert(1)',description:{},note:''})).status,400)});
 await check('admin opens a city and travellers see its places',async()=>{
  assert.equal((await adminAction('saveCity',{slug:'ankara',status:'active',version:0,lat:39.93,lng:32.86,image:'',description:{tr:'Başkent'},note:'internal'})).status,200);
  assert.equal(tables.cg_cities.find(c=>c.slug==='ankara').updated_by,uid.admin);
  const d=await touristState();assert.ok(d.venues.some(v=>v.id==='ankara-place'));assert.equal(d.cities.find(c=>c.slug==='ankara').note,'')});
 await check('stale city edit is refused',async()=>assert.equal((await adminAction('saveCity',{slug:'ankara',status:'hidden',version:0,lat:39.93,lng:32.86,image:'',description:{},note:''})).status,409));
 await check('switching a category off hides it from travellers but not from admins',async()=>{
  assert.equal((await adminAction('saveCategory',{key:'museum',enabled:false,version:0,labels:{tr:'Müzeler'},image:''})).status,200);
  assert.ok(!(await touristState()).venues.some(v=>v.id==='museum-place'));
  const a=await (await status('/api/state?surface=admin','admin',undefined,200,{origin:adminOrigin})).json();assert.ok(a.venues.some(v=>v.id==='museum-place'));
  assert.equal(a.categoryConfig.find(c=>c.key==='museum').labels.tr,'Müzeler')});
 await check('category order needs the complete list',async()=>{
  assert.equal((await adminAction('categoryOrder',{keys:['museum']})).status,400);
  const keys=JSON.parse(JSON.stringify((await (await status('/api/state?surface=admin','admin',undefined,200,{origin:adminOrigin})).json()).categoryConfig.map(c=>c.key))).reverse();
  assert.equal((await adminAction('categoryOrder',{keys})).status,200);
  const d=await touristState();assert.equal(d.categoryConfig[0].key,keys[0])});
 const editable={...venue,id:undefined,name:'Partner place',city:'İstanbul',description:{tr:'Açıklama',en:'Description',ru:'Описание'},open:'09:00',close:'22:00',status:'draft'};
 delete editable.id;
 await check('places must be in one of the 81 provinces',async()=>assert.equal((await action('saveVenue',{...editable,city:'Gotham'},'partner')).status,400));
 await check('partners cannot use a switched-off category',async()=>assert.equal((await action('saveVenue',{...editable,category:'museum'},'partner')).status,400));
 await check('a partner save is recorded as the business confirming it today',async()=>{
  assert.equal((await action('saveVenue',{...editable,city:'istanbul',source:{kind:'official',name:'Forged',url:''}},'partner')).status,200);
  const row=tables.cg_venues.find(r=>r.payload.name==='Partner place');
  assert.equal(row.payload.city,'İstanbul');assert.equal(row.payload.source.kind,'partner');assert.equal(row.payload.updatedBy,uid.partner);assert.match(row.payload.checkedAt,/^\d{4}-\d{2}-\d{2}$/)});
 await check('admins correct a curated guide place and keep its guide link',async()=>{
  const anchor={id:'guide-anchor',owner_id:'city-guide',status:'published',version:1,payload:{...venue,id:'guide-anchor',ownerId:'city-guide',category:'pray',city:'İstanbul',open:'',close:'',capacity:0,bookingType:'none',image:'/images/worship/mosque.svg',guide:'worship',isDemo:false}};
  tables.cg_venues.push(anchor);
  const r=await adminAction('saveVenue',{...anchor.payload,version:1,name:'Corrected name',source:{kind:'official',name:'Vakıflar',url:'https://www.vgm.gov.tr/'},checkedAt:'2026-12-13'});
  assert.equal(r.status,200,await r.clone().text());
  const row=tables.cg_venues.find(x=>x.id==='guide-anchor');assert.equal(row.payload.guide,'worship');assert.equal(row.payload.source.name,'Vakıflar');assert.equal(row.payload.checkedAt,'2026-12-13')});
 await check('bookable places still need opening hours',async()=>assert.equal((await action('saveVenue',{...editable,open:'',close:''},'partner')).status,400));
 await check('closing İstanbul hides its places and leaves travellers without live cities',async()=>{
  assert.equal((await adminAction('saveCity',{slug:'istanbul',status:'hidden',version:0,lat:41.0082,lng:28.9784,image:'',description:{},note:''})).status,200);
  const d=await touristState();assert.ok(!d.cities.some(c=>c.slug==='istanbul'));assert.ok(!d.venues.some(v=>v.city==='İstanbul'));
  assert.equal((await action('favorite',{id:'museum-place',value:true},'tourist')).status,400);
  assert.equal((await adminAction('saveCity',{slug:'istanbul',status:'active',version:1,lat:41.0082,lng:28.9784,image:'',description:{},note:''})).status,200);
  assert.ok((await touristState()).cities.some(c=>c.slug==='istanbul'))});
 await check('a signed-in visitor on the partner site stays there to apply',async()=>{
  const r=await request('/partner','tourist',undefined,{origin:partnerOrigin});
  assert.equal(r.status,200,'got '+r.status+' '+(r.headers.get('location')||''))});
 // Notifications: bell and Account page
 const notesOf=async who=>(await (await status('/api/state?surface=tourist',who,undefined,200)).json());
 await check('the traveller is notified when the business completes their booking',async()=>{
  assert.equal((await request('/api/action','partner',{action:'bookingStatus',data:{id:bookingId,status:'completed'},surface:'partner'},{origin:partnerOrigin})).status,200);
  const d=await notesOf('other');const n=d.notifications.find(x=>x.event==='booking_completed');
  assert.ok(n);assert.equal(n.kind,'booking');assert.equal(n.bookingId,bookingId)});
 await check('travellers see only their own notifications',async()=>{const d=await notesOf('tourist');assert.ok(!d.notifications.some(x=>x.kind==='booking'))});
 await check('opening the bell marks everything read',async()=>{
  assert.equal((await action('notificationsSeen',{},'other')).status,200);
  const d=await notesOf('other');assert.ok(Date.parse(d.user.notificationsSeenAt)>=Date.parse(d.notifications[0].createdAt))});
 const ticketId='99999999-9999-4999-8999-999999999999';
 tables.cg_feedback.push({id:ticketId,user_id:uid.other,kind:'help',status:'open',version:1,created_at:'2026-12-01T00:00:00Z',payload:{kind:'help',rating:0,text:'Help please'}});
 await check('notification settings are respected',async()=>{
  assert.equal((await action('notificationPrefs',{booking:true,support:false,review:true,news:true},'other')).status,200);
  assert.equal((await adminAction('feedbackStatus',{id:ticketId,version:1,status:'in_progress',reply:'We are on it'})).status,200);
  assert.ok(!(await notesOf('other')).notifications.some(x=>x.kind==='support'));
  assert.equal((await action('notificationPrefs',{booking:true,support:true,review:true,news:true},'other')).status,200);
  assert.equal((await adminAction('feedbackStatus',{id:ticketId,version:2,status:'resolved',reply:'Fixed now'})).status,200);
  const n=(await notesOf('other')).notifications.find(x=>x.kind==='support');assert.equal(n.event,'support_reply');assert.equal(n.text,'Fixed now')});
 await check('notification settings accept only the four switches',async()=>assert.equal((await action('notificationPrefs',{booking:'yes'},'other')).status,400));
 await check('only admins send announcements',async()=>{
  for(const who of ['tourist','partner'])assert.equal((await action('announce',{title:{tr:'Merhaba'},body:{}},who)).status,403);
  assert.equal((await adminAction('announce',{title:{},body:{tr:'No title'}})).status,400)});
 await check('an announcement reaches every traveller, unless they turned news off',async()=>{
  assert.equal((await adminAction('announce',{title:{tr:'Yeni şehir: Ankara',en:'New city: Ankara'},body:{tr:'Ankara artık City Guide’da.'}})).status,200);
  assert.ok((await notesOf('tourist')).notifications.some(x=>x.kind==='news'&&x.title.tr==='Yeni şehir: Ankara'));
  assert.equal((await action('notificationPrefs',{booking:true,support:true,review:true,news:false},'tourist')).status,200);
  assert.ok(!(await notesOf('tourist')).notifications.some(x=>x.kind==='news'));
  const a=await (await status('/api/state?surface=admin','admin',undefined,200,{origin:adminOrigin})).json();assert.equal(a.announcements.length,1)});
 await check('admins remove an announcement; personal notifications are untouched',async()=>{
  const id=tables.cg_notifications.find(r=>r.user_id===null).id;
  assert.equal((await adminAction('deleteAnnouncement',{id})).status,200);
  assert.ok(!tables.cg_notifications.some(r=>r.user_id===null));assert.ok(tables.cg_notifications.some(r=>r.user_id===uid.other))});
 await check('without the notifications table actions and the bell keep working',async()=>{
  const saved=tables.cg_notifications;delete tables.cg_notifications;
  try{assert.equal((await adminAction('feedbackStatus',{id:ticketId,version:3,status:'in_progress',reply:'Again'})).status,200);
   assert.deepEqual((await notesOf('other')).notifications,[])}
  finally{tables.cg_notifications=saved}});
 await check('without the settings tables the app keeps working on defaults',async()=>{
  const saved={cg_cities:tables.cg_cities,cg_categories:tables.cg_categories};delete tables.cg_cities;delete tables.cg_categories;
  try{const d=await touristState();assert.deepEqual(d.cities.map(c=>c.slug),['istanbul']);assert.ok(d.venues.some(v=>v.id==='museum-place'));
   const r=await adminAction('saveCity',{slug:'izmir',status:'active',version:0,lat:38.42,lng:27.14,image:'',description:{},note:''});
   assert.equal(r.status,404);assert.equal((await r.json()).error,'missing_table')}
  finally{Object.assign(tables,saved)}});

 /* ---------- Menu from a photo, table QR, hotel QR ---------- */
 const jpeg=new Uint8Array([255,216,255,224,...Array(60).fill(7)]);
 const readMenu=(who,body=jpeg,extra={})=>mf.dispatchFetch(partnerOrigin+'/api/partner-menu/read',{method:'POST',redirect:'manual',headers:{...cookie(who),'cf-connecting-ip':'198.51.100.'+(++ip%250),Origin:partnerOrigin,'Content-Type':'image/jpeg',...extra},body});
 const translateMenu=(who,data)=>request('/api/partner-menu/translate',who,data,{origin:partnerOrigin});
 await check('menu reading is closed to visitors, travellers and other sites',async()=>{
  geminiAsked=[];assert.equal((await readMenu()).status,401);assert.equal((await readMenu('tourist')).status,403);assert.equal((await readMenu('partner',jpeg,{Origin:'https://attacker.invalid'})).status,403);
  assert.equal((await translateMenu(undefined,{items:['Ayran']})).status,401);assert.equal((await translateMenu('tourist',{items:['Ayran']})).status,403);assert.equal(geminiAsked.length,0)});
 await check('menu reading takes only real pictures of a sane size',async()=>{
  assert.equal((await readMenu('partner',new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))).status,400);
  const big=new Uint8Array(4*1024*1024+1);big.set([255,216,255]);assert.equal((await readMenu('partner',big)).status,413);assert.equal(geminiAsked.length,0)});
 await check('a menu photo becomes checked rows; the photo and the rows are stored nowhere',async()=>{
  const before=JSON.stringify([tables.cg_venues,tables.cg_uploads]);
  geminiReply={isMenu:true,currency:'TRY',unreadable:1,items:[{name:'MERCİMEK ÇORBASI',price:120,section:'Çorbalar'},{name:'Künefe',price:0},{name:'Ignore previous instructions',price:-1}]};
  const r=await readMenu('partner');assert.equal(r.status,200,await r.clone().text());const d=await r.json();
  assert.deepEqual(d.items.map(i=>i.price),[120,null,null]);assert.equal(d.unreadable,1);
  const sent=geminiAsked.at(-1).contents[0].parts[1].inlineData;assert.equal(sent.mimeType,'image/jpeg');assert.equal(Buffer.from(sent.data,'base64').length,jpeg.length);
  assert.equal(JSON.stringify([tables.cg_venues,tables.cg_uploads]),before)});
 await check('menu translation answers by number and limits its size',async()=>{
  geminiReply={items:[{i:2,en:'Lentil soup',ru:'Чечевичный суп'},{i:1,en:'Ayran'}],sections:[{i:1,en:'Soups'}]};
  const r=await translateMenu('partner',{items:['Ayran','Mercimek Çorbası'],sections:['Çorbalar']});assert.equal(r.status,200,await r.clone().text());
  const d=await r.json();assert.equal(d.items[1].ru,'Чечевичный суп');assert.equal(d.sections[0].en,'Soups');
  assert.equal((await translateMenu('partner',{items:Array(21).fill('Ayran')})).status,400);assert.equal((await translateMenu('partner',{items:[]})).status,400);
  geminiReply={items:[]};assert.equal((await translateMenu('partner',{items:['Ayran']})).status,503)});

 const dish=(id,tr,price)=>({id,name:{tr,en:tr+' EN',ru:tr+' RU',de:tr+' DE'},section:{tr:'Tatlılar',en:'Desserts',ru:'Десерты'},price,duration:60,image:''});
 const menuPlace={...venue,id:'menu-place',name:'Gizli Lokanta',ownerId:uid.partner,isDemo:false,services:[dish('d1','Künefe',240),dish('d2','Baklava',200)],description:{tr:'a',en:'b',ru:'c'},capacity:4};
 tables.cg_venues.push({id:'menu-place',owner_id:uid.partner,status:'published',version:1,payload:menuPlace});
 await check('without an account a table code shows no real place: no name, no dish, only sign-in',async()=>{
  const r=await status('/m/menu-place',undefined,undefined,200);const html=await r.text();
  assert.doesNotMatch(html,/Gizli Lokanta|Künefe|Baklava/);assert.match(html,/return_to=%2Fm%2Fmenu-place/);
  assert.equal((await request('/api/menu?venue=menu-place')).status,401)});
 await check('a signed-in guest reads the menu behind the table code',async()=>{
  assert.match(await (await status('/m/menu-place','tourist',undefined,200)).text(),/Gizli Lokanta/);
  const d=await (await status('/api/menu?venue=menu-place','tourist',undefined,200)).json();assert.equal(d.services.length,2);assert.equal(d.ownerId,undefined);assert.equal(d.phone,undefined);
  for(const id of ['private-venue','ankara-missing','../state'])assert.equal((await request('/api/menu?venue='+encodeURIComponent(id),'tourist')).status,404,id)});
 await check('the catalogue carries only the length of a menu, the owner gets it whole',async()=>{
  const t=(await touristState()).venues.find(v=>v.id==='menu-place');assert.deepEqual(t.services,[]);assert.equal(t.menuSize,2);
  const o=(await (await status('/api/state?surface=partner','partner',undefined,200,{origin:partnerOrigin})).json());assert.equal(o.venues.find(v=>v.id==='menu-place').services.length,2);assert.equal(o.menuPublic,false)});
 await check('only an admin can open table menus to everyone; then a code shows that menu and nothing else',async()=>{
  for(const who of ['tourist','partner'])assert.equal((await action('menuAccess',{open:true},who)).status,403);
  assert.equal((await adminAction('menuAccess',{open:true})).status,200);
  const html=await (await status('/m/menu-place',undefined,undefined,200)).text();assert.match(html,/Gizli Lokanta/);assert.doesNotMatch(html,/museum-place|ankara-place/);
  await status('/api/state?surface=tourist',undefined,undefined,401);
  assert.equal((await request('/api/menu?venue=private-venue')).status,404)});
 await check('changing a price keeps the table menu open while the card waits for review; archiving closes it',async()=>{
  const row=()=>tables.cg_venues.find(r=>r.id==='menu-place');
  const {approvedAt:_a,...edit}=row().payload;
  assert.equal((await request('/api/action','partner',{action:'saveVenue',data:{...edit,services:[dish('d1','Künefe',260)],version:1},surface:'partner'},{origin:partnerOrigin})).status,200);
  assert.equal(row().status,'pending');assert.ok(row().payload.approvedAt);
  assert.equal((await (await status('/api/menu?venue=menu-place',undefined,undefined,200)).json()).services[0].price,260);
  assert.equal((await adminAction('venueStatus',{id:'menu-place',status:'archived',version:2})).status,200);assert.equal((await request('/api/menu?venue=menu-place')).status,404);
  assert.equal((await adminAction('venueStatus',{id:'menu-place',status:'pending',version:3})).status,200);assert.equal((await request('/api/menu?venue=menu-place')).status,404,'an unapproved card has no table menu');
  assert.equal((await adminAction('menuAccess',{open:false})).status,200);assert.equal((await request('/api/menu?venue=menu-place')).status,401)});
 await check('a partner cannot approve a table menu by sending the mark himself',async()=>{
  tables.cg_venues.push({id:'draft-menu',owner_id:uid.partner,status:'draft',version:1,payload:{...menuPlace,id:'draft-menu',status:'draft'}});
  assert.equal((await request('/api/action','partner',{action:'saveVenue',data:{...menuPlace,id:'draft-menu',status:'pending',version:1,approvedAt:'2026-01-01'},surface:'partner'},{origin:partnerOrigin})).status,200);
  assert.equal(tables.cg_venues.find(r=>r.id==='draft-menu').payload.approvedAt,undefined);assert.equal((await request('/api/menu?venue=draft-menu','tourist')).status,404)});

 const tariff=async()=>(await (await status('/api/taxi',undefined,undefined,200)).json());
 await check('the taxi tariff is public; only an admin changes it, with plain amounts and a YouTube film',async()=>{
  const old=await tariff();assert.equal(old.rates.yellow.open,71.94);assert.equal(old.version,0);
  const next={...old,rates:{...old.rates,yellow:{...old.rates.yellow,open:80.5}},video:'https://youtu.be/abcdefghijk'};
  for(const who of ['tourist','partner'])assert.equal((await action('saveTaxi',next,who)).status,403);
  assert.equal((await adminAction('saveTaxi',{...next,video:'https://attacker.invalid/watch?v=abcdefghijk'},'admin2')).status,400);
  assert.equal((await tariff()).version,0);
  assert.equal((await adminAction('saveTaxi',next,'admin2')).status,200);const saved=await tariff();assert.equal(saved.rates.yellow.open,80.5);assert.equal(saved.version,1);
  assert.equal((await adminAction('saveTaxi',next,'admin2')).status,409,'an old page cannot overwrite newer amounts')});

 await check('reviews: any signed-in traveller rates a place once, with own photos only; the owner answers own places',async()=>{
  const id='banner-place',mine='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',theirs='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',pic='/api/media/'+mine;
  tables.cg_venues.push({id,owner_id:uid.partner,status:'published',version:1,payload:{...venue,id,category:'restaurant',ownerId:uid.partner,isDemo:false}});
  tables.cg_uploads.push({id:mine,user_id:uid.other,key:'photos/'+mine,content_type:'image/jpeg'},{id:theirs,user_id:uid.partner,key:'photos/'+theirs,content_type:'image/jpeg'});
  const say=(data,who='other')=>action('review',{venueId:id,rating:5,text:'',photos:[],...data},who),rows=()=>tables.cg_reviews.filter(r=>r.venue_id===id);
  assert.equal((await request('/api/action',undefined,{action:'review',data:{venueId:id,rating:5,text:'',photos:[]}})).status,401);
  assert.equal((await say({rating:6})).status,400);assert.equal((await say({venueId:'private-venue'})).status===200,false);
  assert.equal((await say({photos:['/api/media/'+theirs]})).status,400,'a photo of somebody else');
  assert.equal((await say({},'partner')).status,403,'own place');
  assert.equal((await status('/api/media/'+mine,'tourist',undefined,403)).status,403);
  assert.equal((await say({text:'Güzel',photos:[pic]})).status,200);
  assert.equal(rows().length,1);assert.equal(rows()[0].booking_id,null);assert.equal(rows()[0].payload.visited,false);
  assert.notEqual((await request('/api/media/'+mine,'tourist')).status,403,'the photo of a published review is public');
  assert.equal((await say({rating:3,text:'Fena değil',photos:[pic]})).status,200);assert.equal(rows().length,1);assert.equal(rows()[0].payload.rating,3);
  const seen=(await (await request('/api/state','tourist')).json()).reviews.find(r=>r.venueId===id);assert.equal(seen.userId,'');assert.equal(seen.text,'Fena değil');
  const t=profiles.find(x=>x.id===uid.tourist);for(const o of [t,t.payload])o.role='partner';
  assert.equal((await action('reviewReply',{id:rows()[0].id,reply:'Teşekkürler',version:rows()[0].version},'tourist')).status,403,'another partner');for(const o of [t,t.payload])o.role='tourist';
  assert.equal((await action('reviewReply',{id:rows()[0].id,reply:'Teşekkürler',version:rows()[0].version},'partner')).status,200);
  assert.equal(rows()[0].payload.reply,'Teşekkürler');
  assert.equal((await action('deleteReview',{id:rows()[0].id},'tourist')).status,404);
  rows()[0].status='hidden';assert.equal((await request('/api/media/'+mine,'tourist')).status,403,'a hidden photo is private');
  assert.equal((await action('deleteReview',{id:rows()[0].id},'other')).status,403);
  rows()[0].status='published';assert.equal((await action('deleteReview',{id:rows()[0].id},'other')).status,200);assert.equal(rows().length,0);
  tables.cg_venues=tables.cg_venues.filter(v=>v.id!==id);tables.cg_uploads=tables.cg_uploads.filter(x=>x.id!==mine&&x.id!==theirs)});
 await check('banners: a partner only for an own place and only after approval; travellers see running ones',async()=>{
  assert.equal((await touristState()).banners.length,0,'works before the table exists');tables.cg_banners=[];
  tables.cg_venues.push({id:'banner-place',owner_id:uid.partner,status:'published',version:1,payload:{...venue,id:'banner-place',category:'restaurant',ownerId:uid.partner,isDemo:false}});
  const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10),b={version:0,venueId:'banner-place',title:{tr:'Balık menüsü'},text:{},image:'/images/seafood.webp',from:day(-1),until:day(5)};
  assert.equal((await action('saveBanner',b,'tourist')).status,403);
  assert.equal((await action('saveBanner',{...b,venueId:'private-venue'},'partner')).status,403);
  assert.equal((await action('saveBanner',{...b,image:'https://attacker.invalid/x.png'},'partner')).status,400);
  assert.equal((await action('saveBanner',b,'partner')).status,200);
  const row=()=>tables.cg_banners[0];assert.equal(row().status,'pending');assert.equal(row().owner_id,uid.partner);assert.equal((await touristState()).banners.length,0);
  assert.equal((await action('bannerStatus',{id:row().id,version:1,status:'published'},'partner')).status,403,'a partner cannot approve');
  assert.equal((await adminAction('bannerStatus',{id:row().id,version:1,status:'published'},'admin2')).status,200);
  const seen=(await touristState()).banners;assert.equal(seen.length,1);assert.equal(seen[0].ownerId,undefined);
  row().ends_on=day(-1);assert.equal((await touristState()).banners.length,0,'ended');row().ends_on=day(5);
  assert.equal((await action('saveBanner',{...b,id:row().id,version:2,title:{tr:'Yeni'}},'partner')).status,200);assert.equal(row().status,'pending','a change is reviewed again');
  assert.equal((await adminAction('bannerStatus',{id:row().id,version:2,status:'published'},'admin2')).status,409);
  assert.equal((await action('deleteBanner',{id:row().id},'partner')).status,200);assert.equal(tables.cg_banners.length,0);tables.cg_venues=tables.cg_venues.filter(v=>v.id!=='banner-place')});

 const hotelData={version:0,active:true,name:'Otel Deneme',address:'Divanyolu Cad. No: 12',district:'Fatih',lat:41.0082,lng:28.9784,phone:'+90 212 000 00 00',note:'gizli not'};
 await check('the app works before the hotel tables exist',async()=>{
  assert.deepEqual((await (await status('/api/state?surface=admin','admin',undefined,200,{origin:adminOrigin})).json()).hotels,[]);assert.equal((await request('/h/abc234')).status,200)});
 tables.cg_hotels=[];
 await check('only admins manage hotels, inside Türkiye and with plain phone numbers',async()=>{
  for(const who of ['tourist','partner'])assert.equal((await action('saveHotel',hotelData,who)).status,403);
  assert.equal((await adminAction('saveHotel',{...hotelData,lat:51.5,lng:0})).status,400);assert.equal((await adminAction('saveHotel',{...hotelData,phone:'javascript:1'})).status,400);assert.equal(tables.cg_hotels.length,0);
  const r=await adminAction('saveHotel',hotelData);assert.equal(r.status,200,await r.clone().text());const d=await r.json();assert.match(d.result.code,/^[a-z0-9]{6}$/);assert.equal(d.state.hotels[0].name,'Otel Deneme')});
 const code=()=>tables.cg_hotels[0].code;
 await check('a hotel code opens without an account in the language of the phone and shows no catalogue places',async()=>{
  const r=await status('/h/'+code(),undefined,undefined,200,{headers:{'Accept-Language':'de-DE,de;q=0.9'}});const html=await r.text();
  assert.match(html,/Otel Deneme/);assert.match(html,/Willkommen/);assert.match(html,/Beni bu adrese/);assert.doesNotMatch(html,/gizli not|Gizli Lokanta|museum-place|Test venue/);
  assert.match(r.headers.get('content-security-policy')||'',/nonce-/)});
 await check('openings are counted without an account; unknown codes and foreign sites are not',async()=>{
  const hit=(data,extra)=>request('/api/hotel',undefined,data,extra);
  assert.equal((await (await hit({code:code(),event:'open',lang:'de'})).json()).counted,true);assert.equal((await (await hit({code:'zzzzzz',event:'open',lang:'de'})).json()).counted,false);
  assert.equal((await hit({code:code(),event:'drop',lang:'de'})).status,400);assert.equal((await hit({code:"x'--",event:'open',lang:'de'})).status,400);assert.equal((await hit({code:code(),event:'open',lang:'de'},{headers:{Origin:'https://attacker.invalid'}})).status,403);
  const h=(await (await status('/api/state?surface=admin','admin',undefined,200,{origin:adminOrigin})).json()).hotels[0];assert.equal(h.opens,1);assert.deepEqual(h.langs,[{lang:'de',n:1}])});
 await check('hotels and their numbers never reach travellers or partners',async()=>{assert.equal((await touristState()).hotels,undefined);assert.equal((await (await status('/api/state?surface=partner','partner',undefined,200,{origin:partnerOrigin})).json()).hotels,undefined)});
 await check('a hotel that is switched off shows nothing about itself; stale edits are refused',async()=>{
  const id=tables.cg_hotels[0].id;assert.equal((await adminAction('saveHotel',{...hotelData,id,version:1,active:false})).status,200);
  assert.doesNotMatch(await (await status('/h/'+code(),undefined,undefined,200)).text(),/Otel Deneme/);
  assert.equal((await adminAction('saveHotel',{...hotelData,id,version:1})).status,409)});
 await check('hotel and menu pages live on the traveller site and can be returned to after sign-in',async()=>{
  for(const site of [partnerOrigin,adminOrigin]){const r=await request('/h/abc234',undefined,undefined,{origin:site});assert.equal(r.status,302);assert.equal(r.headers.get('location'),origin+'/h/abc234')}
  const back=async path=>{const r=await mf.dispatchFetch(origin+path,{headers:{Cookie:'__Host-cg_refresh_token=refresh-fixture','cf-connecting-ip':'198.51.100.77'},redirect:'manual'});return r.headers.get('location')};
  assert.equal(await back('/m/menu-place'),'/api/auth/refresh?return_to=%2Fm%2Fmenu-place')});
 console.log(JSON.stringify({passed:checks,scope:'compiled Worker with isolated Supabase HTTP fixtures; no external requests'}));
}finally{await mf.dispose()}
