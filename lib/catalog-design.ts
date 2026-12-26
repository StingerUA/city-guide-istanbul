import {searchText, type Category, type Lang} from './model';
import {extraTranslation} from './i18n-extra';

/** The order and membership of the supplied HOME PAGE design. */
export const homeCategories: Category[] = ['shopping','restaurant','fun','nightlife','rent','beauty','history','nature','museum','pray','clinic','emergency'];
export const homePhotoFrames: Record<string, [number,number,number,number]> = {
 shopping:[31,526,151,83], restaurant:[211,526,151,83], fun:[391,526,151,83],
 nightlife:[31,679,151,83], rent:[211,679,151,83], beauty:[391,679,151,83],
 history:[31,832,151,83], nature:[211,832,151,83], museum:[391,832,151,83],
 pray:[31,986,151,83], clinic:[211,986,151,83], emergency:[391,986,151,83],
};
const homeEnglish: Record<string,string> = {shopping:'Shopping',restaurant:'Restaurant',fun:'Fun’s',nightlife:'Night Life',rent:'For Rent',beauty:'Hair Style',history:'History',nature:'Nature',museum:'Museum',pray:'Pray',clinic:'Clinic',emergency:'Emergency'};
/** `custom` is a name an admin set for this language (it wins over the design's names). */
export function categoryLabel(category:string,lang:Lang,t:(key:string)=>string,custom=''){if(custom)return custom;return lang==='en' ? homeEnglish[category]||t(category) : t(category)}
export function subcategoryLabel(item:Subcategory,lang:Lang,labels?:Partial<Record<Lang,string>>){
 const custom=labels?.[lang]?.trim();
 if(custom)return custom;
 const extra=extraTranslation('subcategory_'+item.id,lang);
 if(extra)return extra;
 const key=lang as keyof Pick<Subcategory,'ru'|'tr'|'en'>;
 return item[key]||item.en;
}

export type Subcategory = {id:string;en:string;tr:string;ru:string;aliases:string[]};
type Entry = [string,string,string,string,string[]?];
const entries:Partial<Record<Category,Entry[]>> = {
 shopping:[['vip','V.I.P','V.I.P','VIP',['luxury']],['mall','Mall’s','AVM','ТЦ',['mall','malls','shopping mall']],['outlet','Outlet','Outlet','Аутлет'],['historic-shop','H. Shop’s','Tarihi çarşı','Исторические лавки',['historical shop','bazaar']],['street','Streets','Caddeler','Улицы',['street','avenue','cadde']]],
 restaurant:[['fish','Fish','Balık','Рыба'],['steak','Steak','Et','Стейки'],['sushi','Sushi','Suşi','Суши'],['vegan','Vegan','Vegan','Веган'],['sweet','Sweet','Tatlı','Десерты'],['order','Order','Sipariş','Заказать']],
 fun:[['atv','ATV Safari','ATV Safari','Квадроциклы',['atv safari']],['horse-riding','Horse Riding','At binme','Верховая езда',['horseback riding','horse riding','equestrian','binicilik','at binişi','at turu','konnye progulki','конные прогулки','конная прогулка']],['canoe','Canoeing','Kano turu','Походы на каноэ',['canoe','canoe trip','canoeing','kayaking','kano','kanoe','каноэ','сплав на каноэ','поход на каноэ']],['kart','Go Kart','Go Kart','Картинг',['go kart','karting']],['theme-park','Theme Park','Tema parkı','Парк аттракционов'],['polygon','Polygon','Atış poligonu','Тир'],['pool','Pool','Havuz','Бассейн'],['hamam','Turkish Bath','Hamam','Турецкая баня',['hammam','turkish bath','hamam','баня','хамам']],['sauna','Sauna','Sauna','Сауна',['spa','steam room','buhar odası']],['paragliding','Paragliding','Yamaç paraşütü','Параплан'],['skiing','Skiing','Kayak','Лыжи'],['hippodrome','Hippodrome','Hipodrom','Ипподром',['racecourse','race course','horse racing','at yarışı','скачки']]],
 nightlife:[['night-club','Night Club','Gece kulübü','Ночной клуб'],['arabic-dance','Arabic Dance','Oryantal','Восточные танцы'],['striptease','Striptease','Striptiz','Стриптиз'],['karaoke','Karaoke','Karaoke','Караоке'],['live-music','Live Music','Canlı müzik','Живая музыка'],['rock','Rock','Rock','Рок']],
 rent:[['car','Car','Araba','Авто',['automatic','manual','sedan']],['lux-car','VIP Car','VIP araba','Авто VIP-класса',['luxury car','lux car','vip car','lüks araba']],['yacht','Yacht','Yat','Яхта'],['helicopter','Helicopter','Helikopter','Вертолёт'],['jet','VIP Jet','VIP jet','VIP самолёт']],
 beauty:[['beauty-center','Beauty Salons','Güzellik salonları','Салоны красоты',['beauty salon','beauty center','salon','güzellik merkezi','салон красоты']],['coiffeur','Coiffeur','Kuaför','Парикмахер',['couffer','hair salon']],['makeup','Make Up','Makyaj','Макияж',['make up']],['all-in-one','All in One','Hepsi bir arada','Всё в одном']],
 history:[['historical-areas','Historical Areas & Squares','Tarihi Semtler ve Meydanlar','Исторические районы и площади',['historic','historical areas','historical districts','historical squares','sultanahmet','fener balat']],['monuments-fortresses','Monuments, Fortresses, Towers, Walls & Cisterns','Anıtlar, Kaleler, Kuleler, Surlar ve Sarnıçlar','Памятники, крепости, башни, стены и цистерны',['monuments','fortresses','towers','walls','cisterns','aqueducts']]],
 nature:[['nature','Natural Areas','Doğal alanlar','Природа',['natural area']],['beach','Beaches','Plajlar','Пляжи',['beach','plaj','sahil','koy','пляж']]],
 museum:[['palaces-pavilions','Palaces & Pavilions','Saraylar ve Köşkler','Дворцы и павильоны',['national-palaces','national palace','national palaces','milli saraylar','millî saraylar','palace','palaces','pavilion','pavilions','saray','saraylar','köşk','köşkler','kasır','kasırlar']],['history-archaeology','History, Archaeology & Islamic Art','Tarih, Arkeoloji ve İslam Sanatı','История, археология и исламское искусство',['museum','history museum','archaeology','islamic art','arkeoloji','tarih']],['art-modern','Art & Modern Museums','Sanat ve Modern Müzeler','Искусство и современные музеи',['art museum','modern art','painting','heykel']],['science-themed','Science, Technology, Military History & Themed Museums','Bilim, Teknoloji, Askerî Tarih ve Tematik Müzeler','Наука, техника, военная история и тематические музеи',['science museum','technology museum','military history','themed museum','bilim','teknoloji','askeri']]],
 pray:[['mosque','Mosque','Cami','Мечеть'],['church','Church','Kilise','Церковь'],['synagogue','Synagogue','Sinagog','Синагога']],
 clinic:[['surgery','Surgery','Cerrahi','Хирургия'],['hair-transplant','Hair Transplant','Saç ekimi','Пересадка волос',['hair transport']],['tooth','Tooth','Diş','Стоматология',['dental','dentist']]],
 emergency:[['hospital','Hospital','Hastane','Больница'],['pharmacy','Pharmacy','Eczane','Аптека'],['police','Police','Polis','Полиция'],['consulate','Consulates','Konsolosluklar','Консульства',['consulate','consulate general','embassy','başkonsolosluk','konsolosluk','посольство']],['info','Tourist info','Turizm danışma','Турист. справка',['tourist information','danisma']]],
};
/** Kept in the data (places and admin can still use them) but not offered to travellers for now. */
export const hiddenSubcategories=new Set<string>(['arabic-dance','striptease','info']);
/** Ids that share another subcategory's icon (or have none drawn yet). */
export const subcategoryIconFallback:Record<string,string>={'national-palaces':'palaces-pavilions'};
/** Which icon style the sites show: p = premium 3D, c = 1980s comic, m = mix of the two. Files: public/category-icons/<set>-<id>.webp (192 px, transparent). */
export const iconSet:'p'|'c'|'m'='p';
/** ?icons=p|c|m in the address shows another set until the page is reloaded without it, so the owners can compare them on the live site. */
function shownIconSet(){
 const asked=typeof window==='undefined'?'':window.location.search.match(/[?&]icons=([pcm])(?:&|$)/)?.[1];
 if(asked)previewIconSet=asked;
 return previewIconSet||iconSet;
}
let previewIconSet='';
export function subcategoryIconPath(id:string,custom=''){return custom||`/category-icons/${shownIconSet()}-${subcategoryIconFallback[id]||id}.webp`;}
export const subcategories = Object.fromEntries(Object.entries(entries).map(([key,rows])=>[key,rows.map(([id,en,tr,ru,aliases=[]])=>({id,en,tr,ru,aliases}))])) as Record<string,Subcategory[]>;
export function matchesSubcategory(value:string,subcategory:Subcategory,labels?:Partial<Record<Lang,string>>){
 const normalize=(s:string)=>searchText(s).replace(/[^a-zа-я0-9]/g,'');
 const needle=normalize(value);
 return [subcategory.id,subcategory.en,subcategory.tr,subcategory.ru,...subcategory.aliases,...Object.values(labels||{})].some(v=>normalize(String(v||''))===needle);
}
export type SubcategoryVisibility={id:string;category:string;enabled:boolean;position:number};
export const visibleSubcategories=(category:string,config?:readonly SubcategoryVisibility[])=>{
 const rows=subcategories[category]||[];
 if(!config?.length)return rows.filter(c=>!hiddenSubcategories.has(c.id));
 const byId=new Map(config.filter(c=>c.category===category).map(c=>[c.id,c]));
 return rows.filter(c=>byId.has(c.id)?byId.get(c.id)!.enabled:!hiddenSubcategories.has(c.id))
  .sort((a,b)=>(byId.get(a.id)?.position??rows.indexOf(a))-(byId.get(b.id)?.position??rows.indexOf(b)));
};

/** What stands for a category when a place has no known subcategory. */
const categoryIcon:Partial<Record<Category,string>>={shopping:'street',restaurant:'steak',fun:'theme-park',nightlife:'night-club',rent:'car',beauty:'beauty-center',history:'historic',nature:'nature',museum:'museum',pray:'mosque',clinic:'surgery',emergency:'hospital'};
/** The same picture a place has in the category lists, for its pin on the map. */
export function placeIcon(v:{category:Category;subcategory:string},config:readonly {category:string;id:string;icon?:string;labels?:Partial<Record<Lang,string>>}[]=[]){
 const settings=(id:string)=>config.find(c=>c.category===v.category&&c.id===id);
 const sub=(subcategories[v.category]||[]).find(s=>matchesSubcategory(v.subcategory,s,settings(s.id)?.labels));
 return subcategoryIconPath(sub?.id||categoryIcon[v.category]||'street',sub?settings(sub.id)?.icon:'');
}
