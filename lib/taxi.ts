import type {Crossing,Drive} from './road-network';

/**
 * The taxi price from the official tariff (İBB TUHİM, "Toplu Ulaşım Ücret Tarifeleri"). The meter counts
 * kilometres and, below 12.5 km/h, minutes. Tolls are not on the meter: the passenger pays the bridge or
 * tunnel actually used, but not the driver's way back (UKOME, February 2022).
 */
export const TAXI_TYPES=['yellow','turquoise','black'] as const;
export type TaxiType=typeof TAXI_TYPES[number];
export type Rate={/** Opening. */open:number;km:number;/** Per hour of waiting or crawling. */hour:number;/** Lowest price of a trip. */min:number};
export type TaxiTariff={/** YYYY-MM-DD: in force since. */from:string;rates:Record<TaxiType,Rate>;
 tolls:{bridge:number;yss:number;tunnel:number;tunnelNight:number;/** YYYY-MM-DD: the last day these amounts are known to be right. */until:string};
 /** A short film with advice before the ride; empty until there is one. */video:string;version:number};
export const DEFAULT_TARIFF:TaxiTariff={from:'2026-07-20',version:0,video:'',
 rates:{yellow:{open:71.94,km:47.92,hour:598.90,min:230},turquoise:{open:82.73,km:55.10,hour:688.72,min:265},black:{open:122.30,km:81.46,hour:1018.12,min:400}},
 // Bridges since 1 January 2026, the tunnel and the third bridge since 1 July 2026. New tolls come every January.
 tolls:{bridge:59,yss:110,tunnel:330,tunnelNight:165,until:'2026-12-31'}};
export const TARIFF_SOURCE='https://tuhim.ibb.gov.tr/media/27490/2027ucretler.pdf';

/** Hour and weekday in Türkiye. */
const clock=(d:Date)=>{const x=new Date(d.getTime()+3*3600000);return {hour:x.getUTCHours()+x.getUTCMinutes()/60,day:x.getUTCDay(),date:x.toISOString().slice(0,10)}};
/**
 * The most minutes below 12.5 km/h to reckon with. Rough by nature: İstanbul's rush hours are long, long trips
 * run on motorways. Checked against real rides, these numbers are the ones to correct.
 */
export function slowMinutes(km:number,when:Date){
 const {hour,day}=clock(when),weekend=day===0||day===6;
 const perKm=hour<6||hour>=23?.25:!weekend&&(hour>=7&&hour<10.5||hour>=16&&hour<20.5)?1.6:hour<7||hour>=21?.6:weekend&&hour>=13&&hour<20?1.3:1;
 return Math.min(45,Math.max(1,Math.round(perKm*(Math.min(km,8)+.35*Math.max(0,km-8)))));
}
export type TaxiPrice={low:number;high:number;kmLow:number;kmHigh:number;slow:number;/** The shortest-trip price applies. */minimum:boolean};
/** What the meter should show: the direct way with free roads up to a detour in traffic. Rounded outwards to 5 lira. */
export function taxiPrice(km:number,rate:Rate,when:Date):TaxiPrice{
 const kmLow=km,kmHigh=km*1.15+.2,slow=slowMinutes(km,when);
 const low=rate.open+kmLow*rate.km,high=rate.open+kmHigh*rate.km+slow*rate.hour/60;
 return {low:Math.max(rate.min,Math.floor(low/5)*5),high:Math.max(rate.min,Math.ceil(high/5)*5),kmLow,kmHigh,slow,minimum:low<rate.min};
}
export type Toll={crossing:Crossing;/** Null when the known amounts have expired. */amount:number|null};
export function tollOf(crossing:Crossing|null,tariff:TaxiTariff,when:Date):Toll|null{
 if(!crossing)return null;
 const {hour,date}=clock(when),t=tariff.tolls;
 return {crossing,amount:date>t.until?null:crossing==='avrasya'?(hour<5?t.tunnelNight:t.tunnel):crossing==='yss'?t.yss:t.bridge};
}
export type Trip={drive:Drive;price:TaxiPrice;toll:Toll|null};

/** What the rider can report. The words go to the municipality in Turkish, whatever the rider reads. */
export const COMPLAINTS=['meter','refused','route','price','change','rude'] as const;
export type Complaint=typeof COMPLAINTS[number];
const TURKISH:Record<Complaint,string>={meter:'Taksimetreyi açmadı',refused:'Yolcu almayı veya kısa mesafeyi reddetti',route:'Yolu gereksiz yere uzattı',price:'Taksimetrenin yazdığından fazla ücret istedi',change:'Para üstünü vermedi',rude:'Kaba davrandı'};
/** İBB Çözüm Merkezi (Alo 153) on WhatsApp. */
export const COMPLAINT_WHATSAPP='905521530034';
export const PLATE=/^34\s?[A-ZÇĞİÖŞÜ]{1,3}\s?\d{2,5}$/;
export const plate=(text:string)=>text.toLocaleUpperCase('tr').replace(/[^0-9A-ZÇĞİÖŞÜ]/g,'').replace(/^(\d{2})([A-ZÇĞİÖŞÜ]{1,3})(\d+)$/,'$1 $2 $3');
export function complaintText(c:{plate:string;reasons:Complaint[];when:string;from:string;to:string;paid:string;note:string}){
 return ['Merhaba, bir taksi hakkında şikâyetim var.','Plaka: '+c.plate,c.when&&'Tarih ve saat: '+c.when,(c.from||c.to)&&'Güzergâh: '+[c.from,c.to].filter(Boolean).join(' → '),
  c.reasons.length&&'Konu: '+c.reasons.map(r=>TURKISH[r]).join('; '),c.paid&&'Ödenen veya istenen ücret: '+c.paid+' TL',c.note&&'Not: '+c.note,'Gereğinin yapılmasını rica ederim.'].filter(Boolean).join('\n');
}

/** Points everybody asks a taxi for. Public squares, piers and airports, not catalogue places. Turkish names are what the driver reads. */
export type TaxiPlace={id:string;name:string;/** For the driver, in Turkish. */driver:string;detail:string;lat:number;lng:number};
export const TAXI_POINTS:readonly(Omit<TaxiPlace,'driver'>&{ru:string;en:string;group:'airport'|'europe'|'asia'})[]=[
 {id:'ist',group:'airport',name:'İstanbul Havalimanı (IST)',ru:'Аэропорт Стамбул (IST)',en:'Istanbul Airport (IST)',detail:'Arnavutköy',lat:41.2598,lng:28.7424},
 {id:'saw',group:'airport',name:'Sabiha Gökçen Havalimanı (SAW)',ru:'Аэропорт Сабиха Гёкчен (SAW)',en:'Sabiha Gökçen Airport (SAW)',detail:'Pendik',lat:40.9053,lng:29.3093},
 {id:'sultanahmet',group:'europe',name:'Sultanahmet Meydanı',ru:'Площадь Султанахмет',en:'Sultanahmet Square',detail:'Fatih',lat:41.0064,lng:28.9756},
 {id:'taksim',group:'europe',name:'Taksim Meydanı',ru:'Площадь Таксим',en:'Taksim Square',detail:'Beyoğlu',lat:41.0370,lng:28.9850},
 {id:'eminonu',group:'europe',name:'Eminönü İskelesi',ru:'Причал Эминёню',en:'Eminönü Pier',detail:'Fatih',lat:41.0175,lng:28.9745},
 {id:'sirkeci',group:'europe',name:'Sirkeci Garı',ru:'Вокзал Сиркеджи',en:'Sirkeci Station',detail:'Fatih',lat:41.0150,lng:28.9765},
 {id:'karakoy',group:'europe',name:'Karaköy Meydanı',ru:'Площадь Каракёй',en:'Karaköy Square',detail:'Beyoğlu',lat:41.0232,lng:28.9750},
 {id:'galataport',group:'europe',name:'Galataport',ru:'Галатапорт',en:'Galataport',detail:'Beyoğlu',lat:41.0258,lng:28.9826},
 {id:'kabatas',group:'europe',name:'Kabataş İskelesi',ru:'Причал Кабаташ',en:'Kabataş Pier',detail:'Beyoğlu',lat:41.0337,lng:28.9935},
 {id:'besiktas',group:'europe',name:'Beşiktaş Meydanı',ru:'Площадь Бешикташ',en:'Beşiktaş Square',detail:'Beşiktaş',lat:41.0423,lng:29.0067},
 {id:'ortakoy',group:'europe',name:'Ortaköy Meydanı',ru:'Площадь Ортакёй',en:'Ortaköy Square',detail:'Beşiktaş',lat:41.0473,lng:29.0262},
 {id:'levent',group:'europe',name:'Levent Metro',ru:'Метро Левент',en:'Levent Metro',detail:'Beşiktaş',lat:41.0757,lng:29.0142},
 {id:'mecidiyekoy',group:'europe',name:'Mecidiyeköy Meydanı',ru:'Площадь Меджидиекёй',en:'Mecidiyeköy Square',detail:'Şişli',lat:41.0670,lng:28.9950},
 {id:'aksaray',group:'europe',name:'Aksaray Meydanı',ru:'Площадь Аксарай',en:'Aksaray Square',detail:'Fatih',lat:41.0106,lng:28.9500},
 {id:'yenikapi',group:'europe',name:'Yenikapı İskelesi',ru:'Причал Йеникапы',en:'Yenikapı Pier',detail:'Fatih',lat:41.0028,lng:28.9555},
 {id:'eyupsultan',group:'europe',name:'Eyüpsultan Meydanı',ru:'Площадь Эюпсултан',en:'Eyüpsultan Square',detail:'Eyüpsultan',lat:41.0478,lng:28.9340},
 {id:'otogar',group:'europe',name:'Esenler Otogarı',ru:'Автовокзал Эсенлер',en:'Esenler Bus Terminal',detail:'Bayrampaşa',lat:41.0402,lng:28.8945},
 {id:'kadikoy',group:'asia',name:'Kadıköy İskelesi',ru:'Причал Кадыкёй',en:'Kadıköy Pier',detail:'Kadıköy',lat:40.9917,lng:29.0232},
 {id:'uskudar',group:'asia',name:'Üsküdar Meydanı',ru:'Площадь Ускюдар',en:'Üsküdar Square',detail:'Üsküdar',lat:41.0263,lng:29.0157},
 {id:'sogutlucesme',group:'asia',name:'Söğütlüçeşme Garı',ru:'Вокзал Сёгютлючешме',en:'Söğütlüçeşme Station',detail:'Kadıköy',lat:40.9912,lng:29.0378},
 {id:'bostanci',group:'asia',name:'Bostancı İskelesi',ru:'Причал Бостанджи',en:'Bostancı Pier',detail:'Kadıköy',lat:40.9520,lng:29.0940},
];
export const pointName=(p:{name:string;ru:string;en:string},lang:string)=>lang==='tr'?p.name:lang==='ru'?p.ru:p.en;
export const taxiPoint=(id:string,lang:string):TaxiPlace=>{const p=TAXI_POINTS.find(x=>x.id===id)!;return {id:p.id,name:pointName(p,lang),driver:p.name+', '+p.detail,detail:p.detail,lat:p.lat,lng:p.lng}};
