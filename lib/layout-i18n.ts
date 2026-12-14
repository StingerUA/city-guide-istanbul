import type {Lang} from './model';

/** Short labels for navigation added with the desktop and mobile layouts (all 12 app languages). */
const rows:Record<string,Record<Lang,string>>={
 assistant:{ru:'Ассистент',tr:'Asistan',en:'Assistant',de:'Assistent',fr:'Assistant',es:'Asistente',it:'Assistente',pt:'Assistente',ar:'المساعد',zh:'助手',ja:'アシスタント',ko:'어시스턴트'},
 menu:{ru:'Меню',tr:'Menü',en:'Menu',de:'Menü',fr:'Menu',es:'Menú',it:'Menu',pt:'Menu',ar:'القائمة',zh:'菜单',ja:'メニュー',ko:'메뉴'},
 /* short labels for the phone tab bar of the partner and admin panels */
 tab_overview:{ru:'Обзор',tr:'Özet',en:'Overview',de:'Übersicht',fr:'Aperçu',es:'Resumen',it:'Panoramica',pt:'Resumo',ar:'نظرة عامة',zh:'概览',ja:'概要',ko:'개요'},
 tab_venues:{ru:'Заведения',tr:'İşletmeler',en:'Places',de:'Orte',fr:'Lieux',es:'Lugares',it:'Luoghi',pt:'Locais',ar:'الأماكن',zh:'商家',ja:'スポット',ko:'장소'},
 tab_bookings:{ru:'Заявки',tr:'Rezervasyon',en:'Bookings',de:'Buchungen',fr:'Réservations',es:'Reservas',it:'Prenotazioni',pt:'Reservas',ar:'الحجوزات',zh:'预订',ja:'予約',ko:'예약'},
 tab_reviews:{ru:'Отзывы',tr:'Yorumlar',en:'Reviews',de:'Bewertungen',fr:'Avis',es:'Reseñas',it:'Recensioni',pt:'Avaliações',ar:'التقييمات',zh:'评价',ja:'レビュー',ko:'리뷰'},
 tab_support:{ru:'Поддержка',tr:'Destek',en:'Support',de:'Support',fr:'Support',es:'Soporte',it:'Supporto',pt:'Suporte',ar:'الدعم',zh:'客服',ja:'サポート',ko:'지원'},
 account:{ru:'Аккаунт',tr:'Hesabım',en:'Account',de:'Konto',fr:'Compte',es:'Cuenta',it:'Account',pt:'Conta',ar:'الحساب',zh:'账户',ja:'アカウント',ko:'계정'},
};
export function lt(key:string,lang:Lang){return rows[key]?.[lang]||rows[key]?.en||key}
