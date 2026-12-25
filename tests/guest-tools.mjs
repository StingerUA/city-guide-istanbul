/** Menu from a photo, hotel and table QR codes, audio walks: everything that can be checked without a browser. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runnerImport} from 'vite';
const load=async path=>(await runnerImport(path,{configFile:false,logLevel:'error',resolve:{alias:{'@':process.cwd()}}})).module;
const [m,a,h,q,k,w,wi]=await Promise.all(['./lib/menu-draft.ts','./lib/partner-agent.ts','./lib/hotels.ts','./lib/qr-i18n.ts','./lib/walks.ts','./lib/walk-voice.ts','./lib/walk-i18n.ts'].map(load));
const poster=await load('./lib/qr-poster.ts'),bytes=await load('./lib/image-bytes.ts'),model=await load('./lib/model.ts');
let checks=0;
const check=async(name,fn)=>{await fn();checks++;console.log('PASS '+name)};
let counter=0;const id=()=>`00000000-0000-4000-8000-${String(++counter).padStart(12,'0')}`;
const text=tr=>({tr,en:'',ru:''});
const venue=services=>({id:'v1',name:'Lodos',category:'restaurant',subcategory:'fish',city:'İstanbul',district:'Karaköy',address:'Rıhtım 1',lat:41.02,lng:28.97,description:text(''),image:'',gallery:[],phone:'',website:'',
 open:'09:00',close:'22:00',price:0,currency:'TRY',bookingType:'table',capacity:10,alcohol:false,status:'published',isDemo:false,ownerId:'u1',updatedAt:'',version:3,discount:0,services});
const old=()=>[{id:'s1',name:text('Ayran'),price:40,duration:60,image:'/images/seafood.webp'},{id:'s2',name:text('Balık'),price:750,duration:60,image:''}];

await check('a read menu keeps names and prices, never guesses a price',()=>{
 const r=m.parseRead({isMenu:true,currency:'TRY',unreadable:2,items:[{name:'  Mercimek   Çorbası ....',price:120,section:'Çorbalar'},{name:'Künefe',price:0},{name:'Çay',price:-5},{name:'X',price:5},{name:'Su'},{price:9},'x',
  {name:'Mercimek Çorbası',price:120,section:'Çorbalar'},{name:'Rakı',price:99999999},{name:'Lahmacun',price:'120'}]});
 assert.deepEqual(r.items,[{name:'Mercimek Çorbası',price:120,section:'Çorbalar'},{name:'Künefe',price:null,section:''},{name:'Çay',price:null,section:''},{name:'Su',price:null,section:''},{name:'Rakı',price:null,section:''},{name:'Lahmacun',price:null,section:''}]);
 assert.equal(r.unreadable,2);assert.equal(r.currency,'TRY');
 assert.equal(m.parseRead({isMenu:true,currency:'GBP',items:[{name:'Fish',price:9}]}).currency,'');
 assert.equal(m.parseRead({isMenu:false,items:[]}).isMenu,false);assert.equal(m.parseRead('nope'),null);assert.equal(m.parseRead({isMenu:true}),null);
 assert.equal(m.parseRead({isMenu:true,items:Array.from({length:400},(_,i)=>({name:'Yemek '+i,price:i+1}))}).items.length,model.MENU_MAX);
});
await check('pages of one menu join without doubles and keep their headings',()=>{
 const joined=m.joinItems([[{name:'Ayran',price:40,section:'İçecekler'}],[{name:'Su',price:20,section:''},{name:'ayran',price:40,section:''},{name:'Baklava',price:200,section:'Tatlılar'}]]);
 assert.deepEqual(joined.map(i=>[i.name,i.section]),[['Ayran','İçecekler'],['Su','İçecekler'],['Baklava','Tatlılar']]);
});
await check('translations land on the right dish, batches stay within the server limit',()=>{
 let rows=m.rowsFrom(Array.from({length:45},(_,i)=>({name:'Yemek '+i,price:10,section:i<20?'Ana yemekler':'Tatlılar'})),id);
 const batches=m.translationBatches(rows);
 assert.deepEqual(batches.map(b=>[b.items.length,b.sections.length]),[[20,2],[20,0],[5,0]]);
 for(const b of batches){assert.ok(m.translateInput.safeParse(b).success);
  const answer=m.parseTranslation({items:[...b.items].reverse().map(t=>({i:b.items.indexOf(t)+1,en:'Dish '+t.split(' ')[1],de:'Gericht',xx:'no',ru:5})),sections:b.sections.map((s,i)=>({i:i+1,en:'S'+i}))},b.items.length,b.sections.length);
  rows=m.withTranslation(rows,b,answer)}
 assert.equal(rows[37].name.en,'Dish 37');assert.equal(rows[37].name.tr,'Yemek 37');assert.equal(rows[37].name.xx,undefined);assert.equal(rows[37].name.ru,undefined);assert.equal(rows[0].section.en,'S0');assert.equal(rows[40].section.en,'S1');
 assert.equal(m.translationBatches(rows).length,0);
 assert.deepEqual(m.parseTranslation({items:[{i:9,en:'x'},{i:'1',en:'ok'},null]},2,0).items,[{en:'ok'},{}]);
 assert.equal(m.translateInput.safeParse({items:[],sections:[]}).success,false);
 assert.equal(m.translateInput.safeParse({items:Array(21).fill('a')}).success,false);
});
await check('checked rows become a menu: known dishes are updated, new ones added, nothing removed unasked',()=>{
 const rows=[{key:'1',name:{tr:'AYRAN',en:'Ayran (salted yoghurt drink)'},section:{tr:'İçecekler',en:'Drinks'},price:55,keep:true},{key:'2',name:{tr:'Künefe',en:'Künefe'},section:{},price:240,keep:true},{key:'3',name:{tr:'Yanlış'},section:{},price:1,keep:false}];
 const v=venue(old()),next=a.applyOps(v,m.menuOps(v,rows,{id}));
 assert.deepEqual(next.services.map(s=>[s.name.tr,s.price]),[['AYRAN',55],['Balık',750],['Künefe',240]]);
 assert.equal(next.services[0].id,'s1');assert.equal(next.services[0].image,'/images/seafood.webp');assert.equal(next.services[0].section.en,'Drinks');assert.equal(next.services[2].section,undefined);
 assert.deepEqual(a.applyOps(v,m.menuOps(v,rows,{id,replace:true})).services.map(s=>s.name.tr),['AYRAN','Künefe']);
 assert.equal(a.applyOps(v,m.menuOps(v,rows,{id,currency:'EUR'})).currency,'EUR');assert.equal(v.services[0].price,40,'the stored card is not touched');
 assert.equal(m.rowsReady(rows),true);assert.equal(m.rowsReady([{...rows[0],price:null}]),false);assert.equal(m.rowsReady([{...rows[0],keep:false}]),false);
});
await check('a first menu keeps the printed order, a second photo does not reshuffle the card',()=>{
 const rows=m.rowsFrom([{name:'Mercimek',price:100,section:'Çorbalar'},{name:'Ayran',price:45,section:'İçecekler'}],id),v=venue(old());
 const first=m.inPrintedOrder(v,a.applyOps(v,m.menuOps(v,rows,{id})),rows);assert.deepEqual(first.services.map(s=>s.name.tr),['Mercimek','Ayran','Balık']);
 const more=m.rowsFrom([{name:'Çay',price:25,section:'İçecekler'}],id);
 assert.deepEqual(m.inPrintedOrder(first,a.applyOps(first,m.menuOps(first,more,{id})),more).services.map(s=>s.name.tr),['Mercimek','Ayran','Balık','Çay']);
 for(const l of ['de','ar','ja','tr'])assert.match(m.menuPrice(1250.5,'TRY',l),/₺/);assert.match(m.menuPrice(240,'TRY','ar'),/240/);
});
await check('a full menu can be replaced by a new one',()=>{
 const full=venue(Array.from({length:model.MENU_MAX},(_,i)=>({id:'o'+i,name:text('Eski '+i),price:1,duration:60,image:''})));
 const rows=m.rowsFrom(Array.from({length:model.MENU_MAX},(_,i)=>({name:'Yeni '+i,price:5,section:''})),id);
 assert.throws(()=>a.applyOps(full,m.menuOps(full,rows,{id})),/too_many/);
 assert.equal(a.applyOps(full,m.menuOps(full,rows,{id,replace:true})).services.length,model.MENU_MAX);
});
await check('guests read their language, then English, then the printed name',()=>{
 const dish={tr:'Künefe',en:'Künefe (warm cheese dessert)',de:'Künefe (warmes Käsedessert)'};
 assert.equal(m.menuText(dish,'de'),dish.de);assert.equal(m.menuText(dish,'ja'),dish.en);assert.equal(m.menuText(dish,'tr'),'Künefe');assert.equal(m.menuText({tr:'Su',en:''},'fr'),'Su');assert.equal(m.menuText({en:'Tea',tr:''},'tr'),'Tea');assert.equal(m.menuText(undefined,'en'),'');
 const groups=m.menuGroups([{n:1,section:{tr:'Tatlılar'}},{n:2},{n:3,section:{tr:'TATLILAR'}}]);
 assert.deepEqual(groups.map(x=>x.items.map(i=>i.n)),[[1,3],[2]]);
});
await check('only real pictures are accepted by their first bytes',()=>{
 const file=(...start)=>Uint8Array.from([...start,...Array(40).fill(0)]);
 assert.equal(bytes.imageType(file(255,216,255)),'image/jpeg');assert.equal(bytes.imageType(file(137,80,78,71,13,10,26,10)),'image/png');
 assert.equal(bytes.imageType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')),null);assert.equal(bytes.imageType(Uint8Array.from([255,216,255])),null);
});
await check('hotel codes are short, readable and valid',()=>{
 const seen=new Set(Array.from({length:500},()=>h.newHotelCode()));
 assert.ok(seen.size>=499);for(const c of seen){assert.match(c,h.HOTEL_CODE);assert.doesNotMatch(c,/[01oil]/)}
 assert.equal(h.hotelUrl('abc234'),'https://cityguidetr.com/h/abc234');
});
await check('the page opens in the language of the phone',()=>{
 assert.equal(q.preferredLang('de-AT,de;q=0.9,en;q=0.8'),'de');assert.equal(q.preferredLang('nl-NL,nl;q=0.9,ru;q=0.5,en;q=0.7'),'en');assert.equal(q.preferredLang('zh-Hans-CN'),'zh');
 assert.equal(q.preferredLang('nl'),'en');assert.equal(q.preferredLang(null),'en');assert.equal(q.preferredLang('tr;q=0,ar'),'ar');assert.equal(q.preferredLang(['fa-IR','ko-KR']),'ko');
});
await check('the printed code holds the address and stays small enough to print',()=>{
 const size=poster.qrMatrix(h.menuUrl('00000000-0000-4000-8000-000000000001')).length;
 assert.ok(size>=29&&size<=45,String(size));
 assert.deepEqual(poster.wrapText(s=>s.length,'Beni bu adrese götürür müsünüz?',12),['Beni bu','adrese','götürür','müsünüz?']);
 assert.deepEqual(poster.wrapText(s=>s.length,'aaaaaaaaaa bb',4),['aaaa','aaaa','aa','bb']);
 assert.equal(poster.fileSlug('Çınar & Işık Restoran'),'cinar-isik-restoran');
});
const walks=JSON.parse(await readFile('lib/worship-data/places.json','utf8')).routes;
const json=async path=>JSON.parse(await readFile(path,'utf8'));
/** The same records loadWorship() builds, without its browser-only dynamic imports. */
const catalogueOf=async lang=>{const t=(await json(`lib/worship-data/${lang}.json`)).places;return {venues:(await json('lib/worship-data/places.json')).places.map(p=>({id:p.id,name:t[p.id].name,lat:0,lng:0,worship:{history:t[p.id].history,community:t[p.id].community,entry:p.entry}}))}};
for(const lang of ['tr','ru','en'])await check('every stop of every walk has a story to read aloud: '+lang,async()=>{
 const catalogue=await catalogueOf(lang);
 assert.equal(walks.length,5);
 for(const route of walks){
  const stops=k.walkStops(route.stops,catalogue.venues,lang);
  assert.equal(stops.length,route.stops.length,route.id);
  for(const s of stops){assert.ok(s.chunks.length>=3,s.id);for(const c of s.chunks){assert.ok(c.length<=220&&c.length>1,s.id+': '+c);assert.doesNotMatch(c,/[«»"“”]|\bCad\.|Св\.|No:|вв\./,s.id)}}
 }
});
await check('Kuzguncuk is told as it stands: Aya Yorgi beside the synagogue, Aya Panteleimon further up',async()=>{
 const c=await catalogueOf('tr'),stops=k.walkStops(walks.find(r=>r.id==='kuzguncuk').stops,c.venues,'tr');
 assert.deepEqual(stops.map(s=>s.id),['w-kuzguncuk-camii','w-kuzguncuk-surp-krikor-lusavoric-kilisesi','w-kuzguncuk-bet-yaakov-sinagogu','w-aya-panteleimon-kilisesi','w-bet-nissim-sinagogu']);
 assert.match(stops[2].chunks.join(' '),/Aya Yorgi/);assert.doesNotMatch(stops[3].chunks.join(' '),/bitişik/);assert.equal(stops[0].name,'Kuzguncuk Camii');
 // Without a point of its own the mosque uses the one of the church it is attached to.
 const placed=c.venues.map(v=>v.id==='w-kuzguncuk-surp-krikor-lusavoric-kilisesi'?{...v,lat:41.036667,lng:29.030278}:v);
 assert.deepEqual(k.walkStops(['w-kuzguncuk-camii'],placed,'tr')[0].point,{lat:41.036667,lng:29.030278});
});
await check('written signs become spoken words',()=>{
 assert.equal(k.speakable('(Büyükhendek Cad. No:39)','tr'),'(Büyükhendek Caddesi, numara 39)');assert.equal(k.speakable('Sultan II. Abdülhamid','tr'),'Sultan İkinci Abdülhamid');
 assert.equal(k.speakable('в базилике Св. Евфимии','ru'),'в базилике Святой Евфимии');assert.equal(k.speakable('честь султана Абдул-Хамида II, который','ru'),'честь султана Абдул-Хамида Второго, который');
 assert.equal(k.speakable('Church of St. Peter and "Paul"','en'),'Church of Saint Peter and Paul');assert.equal(k.speakable('Sultan Mehmed II granted','en'),'Sultan Mehmed the Second granted');
 assert.deepEqual(k.sentences('Cami 19. yüzyılda yapıldı. İçi sade.','tr'),['Cami 19. yüzyılda yapıldı.','İçi sade.']);
 assert.deepEqual(k.sentences('The 4. Konsil met in 1492. Zevi preached here.','en'),['The 4.','Konsil met in 1492.','Zevi preached here.']);assert.deepEqual(k.sentences('4. Konsil burada toplandı. Bugün açık.','tr'),['4. Konsil burada toplandı.','Bugün açık.']);
 for(const s of k.sentences('kelime '.repeat(100),'tr'))assert.ok(s.length<=220);
});
await check('a story starts at its place, once, and in the order of the route',()=>{
 const stops=[{id:'mosque',point:{lat:41.036667,lng:29.030278}},{id:'church',point:{lat:41.036667,lng:29.030278}},{id:'far',point:{lat:41.0344,lng:29.0303}},{id:'none',point:null}];
 const here={lat:41.0368,lng:29.0301,accuracy:12};
 assert.equal(k.arrivedAt(here,stops,new Set()),'mosque');assert.equal(k.arrivedAt(here,stops,new Set(['mosque'])),'church');assert.equal(k.arrivedAt(here,stops,new Set(['mosque','church'])),null);
 assert.equal(k.arrivedAt({...here,accuracy:900},stops,new Set()),null,'a vague position starts nothing');
 assert.equal(Math.round(k.metres(stops[0].point,stops[2].point)/10),25);
});
await check('the voice speaks the language of the text',()=>{
 const v=(name,lang,localService=true)=>({name,lang,localService,default:false});
 const voices=[v('Zarvox','en-US'),v('Yelda','tr-TR'),v('Google türkçe','tr_TR',false),v('Milena (Enhanced)','ru-RU'),v('Milena','ru-RU')];
 assert.equal(w.pickVoice(voices,'tr').name,'Google türkçe');assert.equal(w.pickVoice(voices,'ru').name,'Milena (Enhanced)');assert.equal(w.pickVoice(voices,'en'),null);
});
await check('every phrase exists in all 12 languages',()=>{
 for(const [t,keys]of [[q.qt,['hotel_title','driver_meaning','menu_note','poster_menu_text','next_guest','menu_locked_text']],[wi.wk,['start','auto','no_voice','respect','failed']]])
  for(const key of keys)assert.equal(new Set(model.languageOptions.map(o=>t(key,o.value))).size,12,key);
});
console.log(checks+' guest tool checks passed');
