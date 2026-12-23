/** Lale, the partner assistant: typed answers, operations and the check of AI answers (lib/partner-agent.ts). */
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const {module:a}=await runnerImport('./lib/partner-agent.ts',{configFile:false,logLevel:'error'});
const {module:words}=await runnerImport('./lib/partner-agent-i18n.ts',{configFile:false,logLevel:'error'});
let checks=0;
function check(name,fn){fn();checks++;console.log('PASS '+name)}
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const photo=n=>'/api/media/'+uuid(n);
const venue=()=>({id:'v1',name:'Lodos',category:'restaurant',subcategory:'fish',city:'İstanbul',district:'Karaköy',address:'Rıhtım 1',lat:41.02,lng:28.97,
 description:{tr:'',en:'',ru:''},image:'/images/categories/restaurant.webp',gallery:[],phone:'',website:'',open:'09:00',close:'22:00',price:0,currency:'TRY',
 bookingType:'table',capacity:10,alcohol:false,status:'published',isDemo:false,ownerId:'u1',updatedAt:'',version:3,discount:0,
 services:[{id:'s1',name:{tr:'Ayran',en:'',ru:''},price:40,duration:60,image:''},{id:'s2',name:{tr:'Balık',en:'',ru:''},price:750,duration:60,image:''}]});
const read=(json,extra={})=>a.readAiAnswer(json,{venue:venue(),photos:[photo(1),photo(2)],categories:['restaurant','fun'],...extra});

check('prices in Turkish and English spelling',()=>{
 for(const [raw,value]of [['120',120],['1.250',1250],['1.250,50',1250.5],['99,90',99.9],['1,250',1250],['12.50',12.5],['1 250',1250],['abc',null],['',null],['-5',null],['9999999',null]])assert.equal(a.parsePrice(raw),value,raw);
});
check('menu lines with and without currency',()=>{
 assert.deepEqual(a.parseMenu('Lahmacun 120\n- Adana kebap — 1.250 TL\nÇay: 25₺'),[{name:'Lahmacun',price:120},{name:'Adana kebap',price:1250},{name:'Çay',price:25}]);
 assert.deepEqual(a.parseMenu('Coca-Cola 330 ml 60'),[{name:'Coca-Cola 330 ml',price:60}]);
 assert.equal(a.parseMenu('Lahmacun'),null);assert.equal(a.parseMenu('Lahmacun 120\nAyran'),null);assert.equal(a.parseMenu(''),null);
});
check('opening hours however they are typed',()=>{
 for(const raw of ['09:00-23:30','9 – 23.30','с 9 до 23:30','9.00 / 23.30'])assert.deepEqual(a.parseHours(raw),{open:'09:00',close:'23:30'},raw);
 assert.deepEqual(a.parseHours('10-24'),{open:'10:00',close:'00:00'});
 for(const raw of ['her zaman','9','25-30','9-12, 13-18'])assert.equal(a.parseHours(raw),null,raw);
});
check('coordinates and map links',()=>{
 const p={lat:41.0256,lng:28.9741};
 for(const raw of ['41.0256, 28.9741','https://www.google.com/maps/@41.0256,28.9741,17z','https://www.google.com/maps/place/X/@41.0,28.9000,17z/data=!3d41.0256!4d28.9741','https://yandex.com.tr/maps/?ll=28.9741%2C41.0256&z=17'])assert.deepEqual(a.parsePoint(raw),p,raw);
 assert.equal(a.parsePoint('https://maps.app.goo.gl/AbC123'),'short');
 assert.equal(a.parsePoint('48.8566, 2.3522'),null);assert.equal(a.parsePoint('Lahmacun 120'),null);
});
check('operations change a copy, never the original',()=>{
 const v=venue(),before=JSON.stringify(v);
 const next=a.applyOps(v,[{type:'set',field:'close',value:'00:30'},{type:'menuAdd',id:uuid(9),name:{ru:'Чай'},price:25},{type:'menuEdit',id:'s1',price:45},{type:'menuRemove',id:'s2'},{type:'photosAdd',urls:[photo(1),photo(2)]}]);
 assert.equal(JSON.stringify(v),before);assert.equal(next.close,'00:30');
 assert.deepEqual(next.services.map(s=>[s.name.tr,s.price]),[['Ayran',45],['Чай',25]]);
 assert.equal(next.image,photo(1),'the first own photo replaces the category picture');assert.equal(next.gallery.length,2);
});
check('a new map point needs a pin and keeps the old one first',()=>{
 const op={type:'branchAdd',id:uuid(5),label:'Kadıköy',address:'Moda 15'};
 assert.throws(()=>a.applyOps(venue(),[op]),e=>e.code==='pin_missing');
 const next=a.applyOps(venue(),a.withPins([op],{0:{lat:40.98,lng:29.02}}));
 assert.equal(next.locations.length,2);assert.equal(next.lat,41.02);assert.match(next.locations[0].id,/^[0-9a-f-]{36}$/);assert.equal(next.locations[1].lat,40.98);
 const moved=a.applyOps(venue(),a.withPins([{type:'branchEdit',id:'main',move:true}],{0:{lat:41.1,lng:29}}));
 assert.equal(moved.lat,41.1);
 assert.throws(()=>a.applyOps(venue(),[{type:'branchRemove',id:'main'}]),'the last point stays');
});
check('a new business starts as a draft',()=>{
 const next=a.applyOps(null,[{type:'create',name:'Moda Kahve',category:'restaurant',address:'Moda 1',locationId:uuid(7),lat:40.98,lng:29.02},{type:'set',field:'open',value:'08:00'}]);
 assert.equal(next.status,'draft');assert.equal(next.id,'');assert.equal(next.open,'08:00');
});
check('AI answer becomes checked operations',()=>{
 const r=read({reply:'Hazırladım',ops:[{op:'menuAdd',text:{tr:'Lahmacun',en:'Lahmacun'},price:120},{op:'menuEdit',ref:'m1',price:50},{op:'set',field:'close',value:'00:00'},{op:'cover',photos:[2]},{op:'branchAdd',name:'Kadıköy',address:'Moda 15'}],buttons:['tips','hack'],suggestions:['Ayran ekle']});
 assert.equal(r.dropped,0);assert.equal(r.proposal.venueId,'v1');assert.equal(r.proposal.ops[1].id,'s1');assert.equal(r.proposal.ops[3].url,photo(2));
 assert.ok(a.needsPin(r.proposal.ops[4]));assert.deepEqual(r.buttons,['tips']);
});
check('wrong AI operations are dropped and counted',()=>{
 const r=read({reply:'x',ops:[{op:'menuEdit',ref:'m99',price:1},{op:'menuAdd',text:{tr:'A'}},{op:'set',field:'ownerId',value:'u2'},{op:'set',field:'close',value:'soon'},{op:'cover',photos:[7]},{op:'status',value:'published'},{op:'set',field:'website',value:'javascript:alert(1)'},{op:'drop'},null,{op:'set',field:'discount',value:'15'}]});
 assert.equal(r.dropped,9);assert.deepEqual(r.proposal.ops,[{type:'set',field:'discount',value:15}]);
 assert.equal(read({ops:[]}),null);assert.equal(read('text'),null);
 assert.equal(read({reply:'x',ops:[{op:'create',name:'Yeni',category:'hotel'}]}).proposal,null,'closed categories cannot be used');
});
check('AI coordinates are ignored: only the partner places the pin',()=>{
 const r=read({reply:'x',ops:[{op:'branchAdd',name:'B',address:'C',lat:1,lng:2}]});assert.ok(a.needsPin(r.proposal.ops[0]));assert.equal(r.proposal.ops[0].lat,undefined);
});
check('advice starts with the cover photo and offers review last',()=>{
 const v=venue();assert.equal(a.venueTips(v).find(t=>!t.done).key,'cover');assert.ok(!a.venueTips(v).some(t=>t.key==='publish'));
 const full={...v,status:'draft',image:photo(1),gallery:[1,2,3,4,5].map(photo),phone:'1',website:'https://a.b',description:{tr:'a',en:'b',ru:'c'},services:[1,2,3].map(i=>({id:'s'+i,name:{tr:'a',en:'b',ru:'c'},price:1,duration:1,image:photo(i)}))};
 assert.deepEqual(a.venueTips(full).filter(t=>!t.done).map(t=>t.key),['publish']);assert.equal(a.venueScore({...full,status:'pending'}),100);
});
check('every phrase exists in all 12 languages',()=>{
 for(const lang of ['tr','ru','en','de','fr','es','it','pt','ar','zh','ja','ko'])for(const key of ['hello','ask_menu','apply','live_note','tip_menuLangs','op_create'])assert.notEqual(words.la(key,lang),key);
});
console.log(checks+' partner assistant checks passed');
