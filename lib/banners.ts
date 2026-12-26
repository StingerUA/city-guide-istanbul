import type {Lang} from './model';

/** An offer of a partner's place on the travellers' home page. */
export type BannerStatus='pending'|'published'|'rejected'|'archived';
export type BannerText=Partial<Record<Lang,string>>;
export type Banner={id:string;venueId:string;ownerId?:string;title:BannerText;text:BannerText;image:string;from:string;until:string;status:BannerStatus;version:number;isDemo?:boolean};
/** How many banners one partner may keep, archived ones aside. */
export const BANNER_MAX=10;

/** The reader's language, then English, then Turkish, then whatever the partner wrote. */
export const bannerText=(t:BannerText,lang:Lang)=>t[lang]||t.en||t.tr||Object.values(t).find(Boolean)||'';
export const bannerLive=(b:Pick<Banner,'status'|'from'|'until'>,today:string)=>b.status==='published'&&b.from<=today&&b.until>=today;
/** Every partner gets the first place in turn: the order moves on by one each day. */
export function inTurn<T>(list:T[],today:string):T[]{
 if(list.length<2)return list;
 const k=Math.floor(Date.parse(today)/86400000)%list.length;return [...list.slice(k),...list.slice(0,k)];
}

type Row=[string,string,string,string,string,string,string,string,string,string,string,string];
const order:Lang[]=['tr','ru','en','de','fr','es','it','pt','ar','zh','ja','ko'];
export const bannerWords={
 offers:['Kampanyalar','Акции','Offers','Angebote','Offres','Ofertas','Offerte','Ofertas','العروض','优惠','キャンペーン','프로모션'],
 ad:['Reklam','Реклама','Ad','Anzeige','Publicité','Anuncio','Annuncio','Anúncio','إعلان','广告','広告','광고'],
 show:['{n}. afişi göster','Показать баннер {n}','Show banner {n}','Banner {n} zeigen','Afficher la bannière {n}','Mostrar el banner {n}','Mostra il banner {n}','Mostrar o banner {n}','عرض اللافتة {n}','显示第{n}张横幅','バナー{n}を表示','배너 {n} 보기'],
 walks_title:['Üç inanç, beş yürüyüş','Три веры, пять прогулок','Three faiths, five walks','Drei Religionen, fünf Touren','Trois religions, cinq balades','Tres religiones, cinco paseos','Tre fedi, cinque passeggiate','Três religiões, cinco passeios','ثلاث ديانات، خمس جولات','三种信仰，五条步行路线','三つの信仰、五つの散歩道','세 종교, 다섯 산책길'],
 walks_text:['Hikâye, yaklaştığında kendi başlar','Рассказ включается сам, когда вы подходите','The story starts as you walk up','Die Geschichte beginnt, wenn Sie ankommen','Le récit démarre à votre approche','El relato empieza cuando te acercas','Il racconto parte quando ti avvicini','A história começa quando se aproxima','تبدأ الحكاية عند اقترابك','走近时自动讲解','近づくと解説が始まります','가까이 가면 이야기가 시작돼요'],
 taxi_title:['Taksi ne tutar?','Сколько стоит такси?','What should a taxi cost?','Was kostet das Taxi?','Combien coûte le taxi ?','¿Cuánto cuesta el taxi?','Quanto costa il taxi?','Quanto custa o táxi?','كم أجرة التاكسي؟','打车要多少钱？','タクシーはいくら？','택시비는 얼마일까요?'],
 taxi_text:['Binmeden önce resmî tarifeyle hesapla','Посчитайте по официальному тарифу до поездки','Work it out at the official fare first','Vorher nach offiziellem Tarif berechnen','Calculez au tarif officiel avant de monter','Calcúlalo antes con la tarifa oficial','Calcolalo prima con la tariffa ufficiale','Calcule antes pela tarifa oficial','احسبها بالتعرفة الرسمية قبل الركوب','上车前按官方价格算一算','乗る前に公式料金で計算','타기 전에 공식 요금으로 계산하세요'],
 demo_title:['İki kişilik balık menüsünde %20','−20% на рыбное меню для двоих','20% off the fish menu for two','20 % auf das Fischmenü für zwei','−20 % sur le menu poisson pour deux','20 % en el menú de pescado para dos','20% sul menù di pesce per due','20% no menu de peixe para dois','خصم 20% على قائمة السمك لشخصين','双人海鲜套餐八折','2名様の魚コース20%オフ','2인 생선 메뉴 20% 할인'],
} satisfies Record<string,Row>;
export function bw(key:keyof typeof bannerWords,lang:Lang,values:Record<string,string|number>={}){
 return bannerWords[key][Math.max(0,order.indexOf(lang))].replace(/\{(\w+)\}/g,(all,k)=>k in values?String(values[k]):all);
}
export const inAllLanguages=(key:keyof typeof bannerWords)=>Object.fromEntries(order.map((l,i)=>[l,bannerWords[key][i]])) as BannerText;
