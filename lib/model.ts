import type {Banner} from './banners';
import type {WorshipInfo} from './worship';
import type {GuideInfo} from './guide';
import type {CityConfig,CategoryConfig,SubcategoryConfig} from './content-config';
import type {DataSource} from './data-quality';
import type {Hotel} from './hotels';
export type Lang='ru'|'tr'|'en'|'de'|'fr'|'es'|'it'|'pt'|'ar'|'zh'|'ja'|'ko';
export type Localized=Partial<Record<Lang,string>> & {ru:string;tr:string;en:string};
export const locale:Record<Lang,string>={
 ru:'ru-RU',tr:'tr-TR',en:'en-GB',de:'de-DE',fr:'fr-FR',es:'es-ES',
 it:'it-IT',pt:'pt-PT',ar:'ar-SA',zh:'zh-CN',ja:'ja-JP',ko:'ko-KR'
};
export const languageOptions:{value:Lang;label:string}[]=[
 {value:'tr',label:'TR · Türkçe'},{value:'en',label:'EN · English'},{value:'ru',label:'RU · Русский'},
 {value:'de',label:'DE · Deutsch'},{value:'fr',label:'FR · Français'},{value:'es',label:'ES · Español'},
 {value:'it',label:'IT · Italiano'},{value:'pt',label:'PT · Português'},{value:'ar',label:'AR · العربية'},
 {value:'zh',label:'ZH · 中文'},{value:'ja',label:'JA · 日本語'},{value:'ko',label:'KO · 한국어'}
];
export function isLang(value:string|null|undefined):value is Lang {
 return !!value&&['ru','tr','en','de','fr','es','it','pt','ar','zh','ja','ko'].includes(value);
}
export function isRtl(lang:Lang){return lang==='ar';}
export const categories=['restaurant','shopping','fun','nightlife','rent','beauty','history','nature','museum','pray','clinic','emergency','hotel'] as const;
export type Category=typeof categories[number];
// Retain historical hotel records, but hide the category until it is enabled.
export const visibleCategories=categories.filter(category=>category!=='hotel');
export function isCategoryEnabled(category:string){return visibleCategories.some(value=>value===category)}
export const categoryImages:Partial<Record<Category,string>>=Object.fromEntries(categories.filter(c=>c!=='hotel').map(c=>[c,'/images/categories/'+c+'.webp']));
export type VenueLocation={id:string;label:string;address:string;lat:number;lng:number};
/** Legacy venues without locations continue to have their original single point. */
export function venueLocations(v:Pick<Venue,'locations'|'address'|'lat'|'lng'|'name'>):VenueLocation[]{
 return v.locations?.length?v.locations:[{id:'main',label:v.name,address:v.address,lat:v.lat,lng:v.lng}];
}
/** `section` is the menu heading the item stands under ("Soups"), in the same languages as the name. */
export type Service={id:string;name:Localized;section?:Localized;price:number;duration:number;image:string};
/** The longest menu one card can hold. */
export const MENU_MAX=150;
export type Venue={id:string;name:string;category:Category;subcategory:string;city:string;district:string;address:string;lat:number;lng:number;description:Localized;image:string;gallery:string[];locations?:VenueLocation[];phone:string;website:string;open:string;close:string;price:number;currency:'TRY'|'USD'|'EUR';bookingType:'table'|'rental'|'appointment'|'ticket'|'stay'|'none';capacity:number;alcohol:boolean;barberAudience?:'men'|'both'|'women';status:'draft'|'pending'|'published'|'archived';isDemo:boolean;ownerId:string;updatedAt:string;version:number;discount:number;services:Service[];worship?:WorshipInfo;place?:GuideInfo;guide?:'worship'|'place';
 /** Where the information comes from, when it was last confirmed (YYYY-MM-DD) and who saved it last. */
 source?:DataSource;checkedAt?:string;updatedBy?:string;
 /** When an admin last approved the card; set by the server only. The table menu needs it (lib/hotels-server.ts). */
 approvedAt?:string;
 /** Travellers get cards without the menu itself, only its length; the menu loads when it is opened. */
 menuSize?:number};
export type Surface='admin'|'partner'|'tourist';
export type Profile={id:string;name:string;email:string;phone:string;language:Lang;homeAddress:string;role:'admin'|'partner'|'tourist';
 /** Everything newer than this is unread. */ notificationsSeenAt?:string;notifyPrefs?:Partial<NotifyPrefs>};
export type NotificationKind='booking'|'support'|'review'|'partner'|'news';
export type NotifyPrefs={booking:boolean;support:boolean;review:boolean;news:boolean};
/** `event` picks the text (see lib/notification-i18n.ts); announcements carry their own title and body per language. */
export type AppNotification={id:string;kind:NotificationKind;event:string;createdAt:string;
 venueId?:string;venueName?:string;bookingId?:string;date?:string;time?:string;text?:string;
 title?:Partial<Record<Lang,string>>;body?:Partial<Record<Lang,string>>};
export type Booking={id:string;venueId:string;locationId?:string;locationLabel?:string;venueName:string;userId:string;name:string;phone:string;date:string;time:string;endDate:string;guests:number;status:'pending'|'confirmed'|'cancelled'|'completed';total:number;currency:string;payment:'onsite'|'demo';isDemo:boolean;note:string;createdAt:string};
export type Review={id:string;venueId:string;bookingId:string;userId:string;author:string;rating:number;text:string;createdAt:string;isDemo:boolean;status?:'published'|'hidden';reply?:string;version?:number;photos?:string[];/** Had a completed booking when writing. */visited?:boolean;editedAt?:string};
export type Feedback={id:string;userId:string;author:string;kind:'app'|'help';rating:number;text:string;createdAt:string;updatedAt:string;status:'open'|'in_progress'|'resolved';reply:string;version:number};
/** A business owner's request to become a partner (reviewed by an admin). */
export type PartnerRequest={userId:string;status:'pending'|'approved'|'rejected';version:number;businessName:string;category:string;district:string;phone:string;website:string;note:string;decisionNote?:string;email?:string;name?:string;createdAt:string;updatedAt:string};
export type AppState={/** Travellers: offers running today. Staff: all they manage. */banners?:Banner[];/** Admin: hotels with a QR link. */hotels?:Hotel[];/** Staff: does the table menu open without an account? */menuPublic?:boolean;notifications?:AppNotification[];announcements?:AppNotification[];cities?:CityConfig[];categoryConfig?:CategoryConfig[];subcategoryConfig?:SubcategoryConfig[];hiddenGuide?:string[];partnerRequest?:PartnerRequest|null;partnerRequests?:PartnerRequest[];user:Profile|null;venues:Venue[];bookings:Booking[];favorites:string[];reviews:Review[];mode:'live'|'preview';revision?:string;users?:Profile[];feedback?:Feedback[]};
export const demoDescription:Localized={
 ru:'Демонстрационная карточка City Guide. Фото из предоставленных макетов. Цены, расписание и условия приведены только для показа.',
 tr:'City Guide örnek kaydı. Görseller sağlanan tasarımlardan alınmıştır. Fiyatlar, saatler ve koşullar yalnızca gösterim amaçlıdır.',
 en:'City Guide sample listing. Photos come from the supplied designs. Prices, hours and terms are illustrative only.',
 de:'City Guide-Demoeintrag. Die Bilder stammen aus den bereitgestellten Entwürfen. Preise, Öffnungszeiten und Bedingungen dienen nur zur Veranschaulichung.',
 fr:'Fiche de démonstration City Guide. Les images proviennent des maquettes fournies. Les prix, horaires et conditions sont donnés à titre indicatif.',
 es:'Ficha de demostración de City Guide. Las imágenes proceden de los diseños proporcionados. Los precios, horarios y condiciones son solo ilustrativos.',
 it:'Scheda dimostrativa City Guide. Le immagini provengono dai layout forniti. Prezzi, orari e condizioni sono puramente indicativi.',
 pt:'Registo de demonstração do City Guide. As imagens vêm dos designs fornecidos. Preços, horários e condições são apenas ilustrativos.',
 ar:'بطاقة تجريبية من City Guide. الصور مأخوذة من التصاميم المقدمة. الأسعار وساعات العمل والشروط لأغراض العرض فقط.',
 zh:'City Guide 演示条目。图片来自提供的设计稿。价格、营业时间和条件仅供展示。',
 ja:'City Guideのデモ掲載情報です。画像は提供されたデザイン案から使用しています。価格、営業時間、条件は説明用です。',
 ko:'City Guide 데모 항목입니다. 이미지는 제공된 디자인 시안에서 가져왔습니다. 가격, 영업시간 및 조건은 예시용입니다.'
};
export const demoVenues:Venue[]=[
['demo-marmara','Marmara Balık','restaurant','Fish','Karaköy','restaurant','table',0,41.0247,28.9755],
['demo-istinye','İstinye Park','shopping','Mall','Sarıyer','shopping','none',0,41.1103,29.0325],
['demo-atv','Forest ATV Experience','fun','ATV Safari','Kemerburgaz','adventure','ticket',1500,41.164,28.901],
['demo-rent','B.C. Rent a Car','rent','Automatic','Arnavutköy','cars','rental',2400,41.181,28.738],
['demo-salon','Beyoğlu Beauty Studio','beauty','Hair Salon','Beyoğlu','salon','appointment',850,41.031,28.977],
['demo-clinic','City Dental Studio','clinic','Dental','Levent','clinic','appointment',0,41.081,29.01],
['demo-museum','Adalar Müzesi','museum','Museum','Büyükada','museum','ticket',200,40.850,29.126],
['demo-mosque','İstanbul · Mimari Rota','pray','Mosque','Beşiktaş','istanbul','none',0,41.042,29.006],
['demo-hospital','İstanbul Medical Point','emergency','Hospital','Nişantaşı','hospital','none',0,41.05,28.993]
].map((v,i)=>({id:String(v[0]),name:String(v[1]),category:v[2] as Category,subcategory:String(v[3]),city:'İstanbul',district:String(v[4]),address:`${v[4]}, İstanbul`,lat:Number(v[8]),lng:Number(v[9]),description:demoDescription,image:`/images/${v[5]}.webp`,gallery:[`/images/${v[5]}.webp`],phone:'',website:'',open:'09:00',close:'22:00',price:Number(v[7]),currency:'TRY',bookingType:v[6] as Venue['bookingType'],capacity:v[6]==='rental'?1:12,alcohol:i===0,status:'published',isDemo:true,ownerId:'demo',updatedAt:'2026-10-08T19:00:00.000Z',version:1,discount:i===0?10:0,services:i===0?[{id:'fish',name:{
 ru:'Рыба на гриле',tr:'Izgara balık',en:'Grilled fish',de:'Gegrillter Fisch',fr:'Poisson grillé',es:'Pescado a la parrilla',it:'Pesce alla griglia',pt:'Peixe grelhado',ar:'سمك مشوي',zh:'烤鱼',ja:'焼き魚',ko:'생선구이'
},price:750,duration:60,image:'/images/restaurant.webp'},{id:'seafood',name:{
 ru:'Морепродукты',tr:'Deniz ürünleri',en:'Seafood selection',de:'Meeresfrüchte-Auswahl',fr:'Sélection de fruits de mer',es:'Selección de mariscos',it:'Selezione di frutti di mare',pt:'Seleção de frutos do mar',ar:'تشكيلة من المأكولات البحرية',zh:'海鲜拼盘',ja:'シーフード盛り合わせ',ko:'해산물 모둠'
},price:1100,duration:60,image:'/images/seafood.webp'}]:[]}));
export function translated(v:Localized|undefined,l:Lang){return v?.[l]||v?.tr||v?.en||v?.ru||''}
export function currency(v:number,c:string,l:Lang){return new Intl.NumberFormat(locale[l],{style:'currency',currency:c,minimumFractionDigits:0,maximumFractionDigits:2}).format(v)}
export function searchText(value:string){return value.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('tr').replaceAll('ı','i').trim()}
export function priceUnit(type:Venue['bookingType']){return type==='rental'?'perDay':type==='stay'?'perNight':type==='ticket'?'perPerson':type==='appointment'?'perAppointment':'perReservation'}
export function istanbulDate(date:Date=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)}
