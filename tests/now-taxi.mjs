/** The "Now" home page, the weather page and the fair taxi: everything that can be checked without a browser. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {runnerImport} from 'vite';
const load=async path=>(await runnerImport(path,{configFile:false,logLevel:'error',resolve:{alias:{'@':process.cwd()}}})).module;
const [n,tw,t,r,f,a,sun]=await Promise.all(['./lib/now-i18n.ts','./lib/taxi-i18n.ts','./lib/taxi.ts','./lib/road-network.ts','./lib/weather-forecast.ts','./lib/advice.ts','./lib/sun-time.ts'].map(load));
let checks=0;
const check=async(name,fn)=>{await fn();checks++;console.log('PASS '+name)};
const HOUR=3600000,at=(day,hour,minute=0)=>new Date(Date.UTC(2026,11,day,hour-3,minute));// December 2026, Türkiye time
const LANGS=['tr','ru','en','de','fr','es','it','pt','ar','zh','ja','ko'];

/** A forecast like the one MET Norway sends: 54 single hours, then blocks of six. */
function met(start,{temp=()=>12,rain=()=>0,symbol=()=>'cloudy',chance=k=>rain(k)?80:5}={}){
 const steps=[],step=(k,hourly)=>{const c=symbol(k),d={instant:{details:{air_temperature:temp(k),relative_humidity:70,wind_speed:4,wind_from_direction:200,dew_point_temperature:6,air_pressure_at_sea_level:1015,cloud_area_fraction:50,fog_area_fraction:0,ultraviolet_index_clear_sky:1}}};
  if(hourly)d.next_1_hours={summary:{symbol_code:c},details:{precipitation_amount:rain(k),probability_of_precipitation:chance(k)}};
  d.next_6_hours={summary:{symbol_code:c},details:{precipitation_amount:rain(k)*6,probability_of_precipitation:chance(k),air_temperature_max:temp(k)+1,air_temperature_min:temp(k)-1}};
  d.next_12_hours={summary:{symbol_code:c}};steps.push({time:new Date(start+k*HOUR).toISOString(),data:d})};
 let k=0;for(;k<54;k++)step(k,true);while(new Date(start+k*HOUR).getUTCHours()%6)k++;for(;k<220;k+=6)step(k,false);
 return {properties:{meta:{updated_at:new Date(start).toISOString()},timeseries:steps}};
}
const forecast=(when,options)=>{const start=Math.floor(when.getTime()/HOUR)*HOUR;return f.buildForecast(met(start,options),when.getTime(),0)};

await check('every new word exists in all 12 languages, with the same blanks to fill',()=>{
 for(const words of [n.nowWords,tw.taxiWords])for(const [key,row] of Object.entries(words)){
  assert.equal(row.length,LANGS.length,key);
  const blanks=s=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join();
  row.forEach((s,i)=>{assert.ok(typeof s==='string'&&s.trim(),key+' '+LANGS[i]);assert.equal(blanks(s),blanks(row[0]),key+' '+LANGS[i])});
 }
});
await check('the forecast has seven days and 48 hours, each day with its own highs, lows and parts',()=>{
 const x=forecast(at(26,14,20),{temp:k=>10+k%24/4,symbol:k=>k<6?'rain':'fair_day',rain:k=>k<6?1.5:0});
 assert.equal(x.days.length,7);assert.equal(x.hours.length,48);
 assert.equal(x.days[0].date,'2026-12-26');assert.equal(x.days[6].date,'2027-01-01');
 for(const d of x.days){assert.ok(d.max>=d.min);assert.ok(d.symbol);assert.equal(d.parts.length,4)}
 assert.equal(x.days[1].parts.filter(Boolean).length,4,'tomorrow has night, morning, afternoon and evening');
 assert.equal(x.days[0].rain,9,'six hours with 1.5 mm each');assert.equal(x.days[3].rain,0);
 assert.equal(x.symbol,'rain');assert.equal(f.buildForecast({},0,0),null);assert.equal(f.buildForecast({properties:{timeseries:[]}},0,0),null);
});
await check('wind makes it feel colder, humid heat warmer',()=>{
 assert.ok(f.feelsLike(8,75,9)<4);assert.ok(f.feelsLike(33,70,1)>36);
});
await check('the page says when the rain starts and when it stops, a single dry hour does not end it',()=>{
 const when=at(26,12,20),start=Math.floor(when.getTime()/HOUR)*HOUR,turn=rain=>f.rainTurn(forecast(when,{rain}),when.getTime());
 assert.deepEqual(turn(k=>k>=4&&k<9?1:0),{now:false,at:start+4*HOUR});
 assert.deepEqual(turn(k=>k<5?1:0),{now:true,at:start+5*HOUR});
 assert.deepEqual(turn(k=>k<9&&k!==4?1:0),{now:true,at:start+9*HOUR});
 assert.deepEqual(turn(()=>0),{now:false,at:null});assert.deepEqual(turn(()=>1),{now:true,at:null});
});
const place=(id,category,lat,lng,more={})=>({id,name:id,category,subcategory:'',city:'İstanbul',district:'',address:'',lat,lng,description:{tr:'',en:'',ru:''},image:'/images/places/'+id+'.webp',gallery:[],services:[],open:'',close:'',status:'published',isDemo:false,...more});
const places=[place('g-sultanahmet-meydani','history',41.0064,28.9756),place('g-topkapi-sarayi','history',41.0115,28.9833),place('g-yerebatan-sarnici','history',41.0084,28.9779),place('g-galata-kulesi','history',41.0256,28.9741),place('g-turk-islam-eserleri','museum',41.0063,28.9746),
 place('g-arkeoloji-muzeleri','museum',41.0117,28.9813),place('g-istanbul-modern','museum',41.0265,28.9838),place('g-kapalicarsi','shopping',41.0106,28.9680),place('g-istiklal-caddesi','shopping',41.0340,28.9780,{subcategory:'street'}),place('g-gulhane-parki','nature',41.0131,28.9811),place('lokanta','restaurant',41.0232,28.9771)];
const near={lat:41.0072,lng:28.9770},advise=(when,options,more={})=>a.advise({venues:places,now:when,forecast:options?forecast(when,options):null,near,...more});
await check('three different ideas at every hour of a week, with and without a forecast or a position',()=>{
 for(let h=0;h<168;h++)for(const options of [null,{},{rain:()=>1}])for(const spot of [near,null]){
  const when=new Date(at(26,0).getTime()+h*HOUR),list=advise(when,options,{near:spot});
  assert.equal(list.length,3,when.toISOString());assert.equal(new Set(list.map(x=>x.venue.id)).size,3);
 }
});
await check('in the rain every idea has a roof, before the rain one of them does',()=>{
 const roof=new Set(['g-yerebatan-sarnici','g-turk-islam-eserleri','g-arkeoloji-muzeleri','g-istanbul-modern','g-kapalicarsi','lokanta']);
 for(const x of advise(at(29,12),{rain:()=>1}))assert.ok(roof.has(x.venue.id),x.venue.id);
 const later=advise(at(29,12),{rain:k=>k>=4?1:0}).find(x=>x.reason==='rain_later');
 assert.ok(roof.has(later.venue.id));assert.equal(later.at,at(29,16).getTime());
});
await check('visitors without an account get dry ideas in the rain too',async()=>{
 const list=(await load('./lib/guest-demo.ts')).guestState('tourist','tr').venues;assert.ok(list.length>=6&&list.every(v=>v.isDemo));
 for(let h=9;h<22;h++){const ideas=a.advise({venues:list,now:at(29,h),forecast:forecast(at(29,h),{rain:()=>1}),near:null});assert.equal(ideas.length,3);
  for(const x of ideas)assert.ok(!['nature','fun','rent','history'].includes(x.venue.category)||['hamam','sauna'].includes(x.venue.subcategory),h+': '+x.venue.name+' '+x.venue.category)}
});
await check('museums are not offered in the evening or on their closing days',()=>{
 const shown=when=>new Set([0,1,2,3,4].flatMap(turn=>advise(when,{},{turn})).map(x=>x.venue.id));
 assert.ok(!shown(at(29,12)).has('g-topkapi-sarayi'),'Topkapı is closed on Tuesdays');
 assert.ok(!shown(at(27,12)).has('g-kapalicarsi'),'the Grand Bazaar is closed on Sundays');
 assert.ok(!shown(at(28,12)).has('g-istanbul-modern'),'most museums are closed on Mondays');
 for(const id of shown(at(30,19)))assert.ok(!/muze|eserleri|modern|topkapi/.test(id),id);
});
await check('the sunset idea comes only when there is time to walk there',()=>{
 const {sunset}=sun.sunTimes(at(26,12)),before=m=>new Date(Math.ceil(sunset-m*60000));
 const first=advise(before(75),{})[0];assert.equal(first.reason,'sunset_make_it');assert.equal(first.venue.id,'g-galata-kulesi');assert.ok(first.walk<=45);
 assert.notEqual(advise(before(25),{})[0].reason,'sunset_make_it');
 assert.deepEqual(a.headline(before(48)),{kind:'sunset',minutes:48});assert.equal(a.headline(at(26,14)).kind,'day');assert.equal(a.headline(at(26,23)).kind,'night');
});
await check('the meter price follows the official tariff',()=>{
 const y=t.DEFAULT_TARIFF.rates.yellow,noon=at(30,12);
 const p=t.taxiPrice(10,y,noon);assert.equal(p.low,550);// 71.94 + 10 × 47.92 = 551.14, rounded down to 5 lira
 assert.ok(p.high>p.low&&p.high<p.low*1.6);assert.equal(p.minimum,false);
 const short=t.taxiPrice(1,y,noon);assert.equal(short.low,230);assert.equal(short.minimum,true);
 assert.ok(t.taxiPrice(10,t.DEFAULT_TARIFF.rates.black,noon).low>t.taxiPrice(10,t.DEFAULT_TARIFF.rates.turquoise,noon).low);
 assert.ok(t.slowMinutes(10,at(30,18))>t.slowMinutes(10,at(30,3)),'rush hour is slower than night');
});
await check('old toll amounts disappear by themselves after the last known day',()=>{
 const T=t.DEFAULT_TARIFF;
 assert.equal(t.tollOf(null,T,at(30,12)),null);assert.equal(t.tollOf('bridge15',T,at(31,23)).amount,59);assert.equal(t.tollOf('yss',T,at(31,12)).amount,110);
 assert.equal(t.tollOf('avrasya',T,at(31,3)).amount,165);assert.equal(t.tollOf('avrasya',T,at(31,12)).amount,330);
 assert.deepEqual(t.tollOf('bridge15',T,at(32,1)),{crossing:'bridge15',amount:null});
});
await check('the tariff form refuses other sites, impossible dates and odd amounts',async()=>{
 const {tariffInput}=await load('./lib/taxi-input.ts'),T=t.DEFAULT_TARIFF,ok=more=>tariffInput.safeParse({...T,...more}).success;
 assert.ok(ok({}));assert.ok(ok({video:'https://www.youtube.com/watch?v=abcdefghijk'}));assert.ok(ok({video:'https://youtube.com/shorts/abcdefghijk'}));
 for(const bad of [{video:'https://attacker.invalid/watch?v=abcdefghijk'},{video:'https://youtube.com.attacker.invalid/watch?v=abcdefghijk'},{video:'javascript:alert(1)'},{from:'2026-13-40'},{rates:{...T.rates,yellow:{...T.rates.yellow,km:-1}}},{rates:{yellow:T.rates.yellow}},{tolls:{...T.tolls,bridge:'59'}}])assert.ok(!ok(bad),JSON.stringify(bad));
});
await check('the road map gives sensible distances and knows the bridge',async()=>{
 const net=new r.RoadNetwork(new Uint8Array(gunzipSync(await readFile('public/map/roads/istanbul-roads.bin'))));
 const p=id=>t.TAXI_POINTS.find(x=>x.id===id),km=(from,to,low,high,crossing=null)=>{
  const d=net.drive(p(from),p(to),['avrasya']);assert.ok(d,from+' '+to);assert.ok(d.km>low&&d.km<high,`${from} → ${to}: ${d.km}`);assert.equal(d.crossing,crossing,from+' → '+to)};
 km('sultanahmet','taksim',4,8);km('ist','sultanahmet',40,56);km('taksim','kadikoy',12,20,'bridge15');km('saw','kadikoy',28,46);km('besiktas','ortakoy',1.4,3.5);
 assert.ok(net.drive(p('sultanahmet'),p('kadikoy'),['bridge15','fsm','yss']).crossing==='avrasya','the tunnel is the way without bridges');
 for(const x of t.TAXI_POINTS)if(x.id!=='taksim')assert.ok(net.drive(p('taksim'),x,['avrasya']),x.id);
});
await check('a complaint is written in Turkish and holds only what the rider typed',()=>{
 assert.equal(t.plate('34tca12'),'34 TCA 12');assert.ok(t.PLATE.test('34 TCA 12'));assert.ok(!t.PLATE.test('06 ABC 123'));
 const text=t.complaintText({plate:'34 TCA 12',reasons:['meter','price'],when:'26 Aralık 2026 18:20',from:'Taksim',to:'Kadıköy',paid:'900',note:''});
 assert.match(text,/Plaka: 34 TCA 12/);assert.match(text,/Taksimetreyi açmadı; Taksimetrenin yazdığından fazla/);assert.match(text,/900 TL/);assert.doesNotMatch(text,/Not:/);
});
const [bn,lm,fx,bi]=await Promise.all(['./lib/banners.ts','./lib/landmarks.ts','./lib/exchange.ts','./lib/banner-input.ts'].map(load));
await check('banners: words in 12 languages, only approved ones between their dates, partners take turns',()=>{
 for(const [k,row] of Object.entries(bn.bannerWords)){assert.equal(row.length,12,k);assert.ok(row.every(s=>s.trim()),k)}
 const b={status:'published',from:'2026-12-20',until:'2026-12-26'};
 assert.ok(bn.bannerLive(b,'2026-12-26'));assert.ok(!bn.bannerLive(b,'2026-12-27'));assert.ok(!bn.bannerLive(b,'2026-12-19'));assert.ok(!bn.bannerLive({...b,status:'pending'},'2026-12-22'));
 assert.equal(bn.bannerText({tr:'Balık',ru:'Рыба'},'de'),'Balık');assert.equal(bn.bannerText({tr:'Balık',ru:'Рыба'},'ru'),'Рыба');
 const first=[26,27,28].map(d=>bn.inTurn(['a','b','c'],'2026-12-'+d)[0]);assert.equal(new Set(first).size,3);
 const good={version:0,venueId:'v',title:{tr:'Balık'},text:{},image:'/images/seafood.webp',from:'2026-12-26',until:'2026-12-30'},ok=x=>bi.bannerInput.safeParse({...good,...x}).success;
 assert.ok(ok({}));for(const bad of [{title:{tr:' '}},{title:{tr:'x'.repeat(61)}},{image:'https://attacker.invalid/a.png'},{image:''},{until:'2026-12-25'},{until:'2028-12-25'},{from:'2026-02-30'}])if(bad.image!=='')assert.ok(!ok(bad),JSON.stringify(bad));
});
await check('the weather page goes round the sights whose pictures are ready',async()=>{
 const L=lm.LANDMARKS;assert.equal(L.length,5);assert.equal(lm.nextLandmark(null).id,'ayasofya');assert.equal(lm.nextLandmark('gone').id,'ayasofya');
 const all=L.map(l=>({...l,ready:true}));let id=null;const seen=[];for(let i=0;i<6;i++){id=lm.nextLandmark(id,all).id;seen.push(id)}
 assert.equal(new Set(seen).size,5);assert.equal(seen[5],seen[0]);
 for(const l of lm.readyLandmarks()){for(const p of ['dawn','morning','noon','evening','night'])for(const w of [720,1440])await readFile('public'+lm.landmarkPhoto(l.id,p,w));await readFile('public'+lm.landmarkSky(l.id))}
});
await check('the converter reads both decimal signs and converts between any two currencies',()=>{
 const rates={TRY:1,USD:.02,EUR:.016};
 assert.equal(fx.convert(100,'USD','TRY',rates),5000);assert.ok(Math.abs(fx.convert(100,'EUR','USD',rates)-125)<1e-9);assert.equal(fx.convert(1,'USD','GBP',rates),null);
 assert.equal(fx.readAmount('1 250,5'),1250.5);assert.equal(fx.readAmount('12.75'),12.75);for(const x of ['','abc','-5','1,2,3'])assert.equal(fx.readAmount(x),null,x);
});
await check('rain and water stay slow',async()=>{
 const [water,rain]=await Promise.all(['lib/water-gl.ts','lib/weather-gl.ts'].map(x=>readFile(x,'utf8')));
 assert.match(water,/PACE=\.5/);assert.match(rain,/RAIN_PACE=\.27/);
});
console.log(`PASS ${checks} now and taxi checks`);
