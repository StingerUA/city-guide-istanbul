import {inAllLanguages} from './banners';
import {demoVenues,type AppState,type Booking,type Category,type Lang,type Review,type Surface,type Venue} from './model';
import {allLanguages,gt} from './guest-i18n';

/**
 * What visitors without an account see on the tourist and partner sites: invented places,
 * bookings, reviews and figures, every one marked as a sample (isDemo) and described as
 * not real. Nothing here comes from the database. No sample worship places, clinics or
 * emergency services: those categories stay empty rather than show something made up.
 */
const description=allLanguages('guest_description','guest_venue_note') as Venue['description'];
const SAMPLE='sample',PARTNER='sample-partner';

type Row=[id:string,name:string,category:Category,subcategory:string,district:string,image:string,booking:Venue['bookingType'],price:number,lat:number,lng:number,extra?:Partial<Venue>];
const rows:Row[]=[
 ['sample-lodos','Lodos Balık Evi','restaurant','Balık','Karaköy','/images/seafood.webp','table',0,41.0255,28.9772,{open:'12:00',close:'23:30',alcohol:true,discount:10,gallery:['/images/seafood.webp','/images/restaurant.webp'],services:demoVenues[0]?.services||[]}],
 ['sample-sabah','Sabah Sefası Kahvaltı','restaurant','Kahvaltı','Kuzguncuk','/images/restaurant.webp','table',0,41.0352,29.0306,{open:'08:00',close:'16:00'}],
 ['sample-marti','Gece Martısı Teras','nightlife','Teras bar','Ortaköy','/images/categories/nightlife.webp','table',0,41.0479,29.0262,{open:'18:00',close:'02:00',alcohol:true,discount:15}],
 ['sample-patika','Yeşil Patika Doğa Yürüyüşü','nature','Rehberli yürüyüş','Sarıyer','/images/categories/nature.webp','ticket',450,41.1789,28.9886,{open:'07:30',close:'18:00'}],
 ['sample-atv','Orman ATV Turu','fun','ATV safari','Kemerburgaz','/images/adventure.webp','ticket',1500,41.164,28.901,{open:'10:00',close:'19:00'}],
 ['sample-tekne','Mavi Rota Tekne Kiralama','rent','Tekne','Bebek','/images/categories/rent.webp','rental',6500,41.0771,29.0434,{open:'09:00',close:'20:00'}],
 ['sample-hare','Hare Güzellik Stüdyosu','beauty','Kuaför','Nişantaşı','/images/salon.webp','appointment',850,41.0503,28.9946,{open:'10:00',close:'20:00'}],
 ['sample-carsi','Çarşı Sokak Butikleri','shopping','Butik','Beyoğlu','/images/shopping.webp','none',0,41.0329,28.9799,{open:'10:00',close:'21:00'}],
 ['sample-cini','Çini ve Seramik Galerisi','museum','Galeri','Beyoğlu','/images/museum.webp','ticket',200,41.0344,28.9771,{open:'10:00',close:'18:00'}],
 ['sample-balat','Renkli Sokaklar Foto Turu','history','Yürüyüş turu','Balat','/images/categories/history.webp','ticket',350,41.0297,28.9487,{open:'09:00',close:'17:00'}],
];
/** The partner preview "owns" these three. */
const partnerPlaces=new Set(['sample-lodos','sample-marti','sample-sabah']);

const day=86400000;
const iso=(offsetDays:number)=>new Date(Date.now()+offsetDays*day).toISOString();
const date=(offsetDays:number)=>iso(offsetDays).slice(0,10);

function venues(surface:Surface):Venue[]{
 return rows.map(([id,name,category,subcategory,district,image,bookingType,price,lat,lng,extra])=>({
  id,name,category,subcategory,city:'İstanbul',district,address:district+', İstanbul',lat,lng,description,image,gallery:[image],
  phone:'',website:'',open:'09:00',close:'22:00',price,currency:'TRY',bookingType,capacity:bookingType==='rental'?1:24,alcohol:false,
  status:surface==='partner'&&id==='sample-sabah'?'pending':'published',isDemo:true,
  ownerId:surface==='partner'&&partnerPlaces.has(id)?PARTNER:SAMPLE,updatedAt:iso(-3),version:1,discount:0,services:[],...extra
 }));
}

const venueName=(id:string)=>rows.find(r=>r[0]===id)?.[1]||'';
function booking(id:string,venueId:string,who:string,offset:number,time:string,guests:number,status:Booking['status'],total:number,note='',userId=''):Booking{
 const d=date(offset);
 return{id,venueId,venueName:venueName(venueId),userId,name:who,phone:'',date:d,time,endDate:d,guests,status,total,currency:'TRY',payment:'onsite',isDemo:true,note,createdAt:iso(Math.min(offset,0)-2)};
}
function review(id:string,venueId:string,author:string,rating:number,text:string,offset:number,reply=''):Review{
 return{id,venueId,bookingId:'',userId:'',author,rating,text,createdAt:iso(offset),isDemo:true,status:'published',reply,version:1};
}
const reviews:Review[]=[
 review('sample-r1','sample-lodos','Elif Y.',5,'Balıklar çok tazeydi, manzara harika. Kesinlikle tekrar geleceğiz.',-2,'Teşekkür ederiz Elif Hanım, sizi yeniden ağırlamaktan mutluluk duyarız!'),
 review('sample-r2','sample-lodos','Daniel R.',4,'Great seafood and friendly staff. Service was a little slow on a busy Friday.',-6),
 review('sample-r3','sample-marti','Zeynep K.',5,'Gün batımında kokteyller ve köprü manzarası muhteşemdi!',-1),
 review('sample-r4','sample-marti','Murat A.',3,'Müzik biraz yüksekti, onun dışında güzel bir akşamdı.',-9),
 review('sample-r5','sample-sabah','Sofia L.',5,'Kahvaltı tabağı çok zengin, fiyatı da makul. Bahçe çok huzurlu.',-4,'Afiyet olsun, yine bekleriz!'),
 review('sample-r6','sample-atv','Kerem D.',5,'Rehberler çok ilgiliydi, parkur tam kıvamında.',-12),
 review('sample-r7','sample-patika','Hana S.',4,'Easy walk with beautiful sea views at the end.',-15),
 review('sample-r8','sample-hare','Ayşe T.',5,'Saç kesimim tam istediğim gibi oldu.',-7),
];

/** Sample state for a visitor who has not signed in. */
export function guestState(surface:Surface,lang:Lang):AppState{
 const base={venues:venues(surface),banners:[{id:'sample-banner',venueId:'sample-lodos',title:inAllLanguages('demo_title'),text:{},image:'/images/seafood.webp',from:date(-2),until:date(12),status:'published' as const,version:1,isDemo:true}],reviews,favorites:[] as string[],feedback:[],mode:'preview' as const,revision:'guest'};
 if(surface==='partner')return{...base,
  user:{id:PARTNER,name:gt('guest_name',lang),email:'',phone:'',language:lang,homeAddress:'',role:'partner'},
  bookings:[
   booking('CG-41203','sample-lodos','Elif Yılmaz',0,'20:00',2,'pending',0,'Pencere kenarı rica ederiz.'),
   booking('CG-41187','sample-marti','Burak Tan',0,'21:30',4,'pending',0),
   booking('CG-41152','sample-lodos','Sophie Martin',1,'19:30',2,'confirmed',2400),
   booking('CG-41098','sample-sabah','Kerem Aydın',2,'10:00',3,'confirmed',1350),
   booking('CG-41076','sample-marti','Hana Suzuki',2,'22:00',2,'confirmed',1800),
   booking('CG-41021','sample-lodos','Mert Koç',4,'20:30',6,'confirmed',7200,'Doğum günü kutlaması'),
   booking('CG-40964','sample-lodos','Laura Pérez',-1,'19:00',2,'completed',2650),
   booking('CG-40911','sample-marti','Ömer Bulut',-3,'21:00',5,'completed',4100),
   booking('CG-40873','sample-sabah','Zeynep Demir',-5,'09:30',2,'cancelled',0),
  ]};
 return{...base,user:null,
  bookings:[
   booking('CG-30417','sample-lodos','',3,'19:30',2,'confirmed',0,'Pencere kenarı lütfen.'),
   booking('CG-30552','sample-hare','',5,'14:00',1,'pending',850),
   booking('CG-29874','sample-atv','',-10,'11:00',2,'completed',3000),
  ]};
}
