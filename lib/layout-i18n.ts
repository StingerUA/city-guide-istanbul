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
 /* AI assistant: conversation starters and the voice note (no provider names shown to travellers) */
 starter_today:{ru:'Чем заняться сегодня в городе?',tr:'Bugün şehirde ne yapabilirim?',en:'What can I do in the city today?',de:'Was kann ich heute in der Stadt unternehmen?',fr:'Que faire en ville aujourd’hui ?',es:'¿Qué puedo hacer hoy en la ciudad?',it:'Cosa posso fare oggi in città?',pt:'O que posso fazer hoje na cidade?',ar:'ماذا يمكنني أن أفعل اليوم في المدينة؟',zh:'今天在城里可以做什么？',ja:'今日、街で何ができる？',ko:'오늘 도시에서 뭘 할 수 있을까?'},
 starter_food:{ru:'Посоветуй открытый ресторан рядом',tr:'Yakınımda açık bir restoran öner',en:'Suggest an open restaurant near me',de:'Empfiehl mir ein geöffnetes Restaurant in der Nähe',fr:'Suggère-moi un restaurant ouvert près d’ici',es:'Recomiéndame un restaurante abierto cerca',it:'Consigliami un ristorante aperto qui vicino',pt:'Sugira um restaurante aberto perto de mim',ar:'اقترح مطعماً مفتوحاً بالقرب مني',zh:'推荐一家附近正在营业的餐厅',ja:'近くで営業中のレストランを教えて',ko:'근처에 영업 중인 식당을 추천해 줘'},
 starter_evening:{ru:'Составь короткий план на вечер',tr:'Bu akşam için kısa bir plan yap',en:'Make a short plan for this evening',de:'Plane mir einen kurzen Abend',fr:'Prépare-moi un petit programme pour ce soir',es:'Hazme un plan corto para esta noche',it:'Fammi un breve programma per stasera',pt:'Faça um plano curto para esta noite',ar:'ضع لي خطة قصيرة لهذا المساء',zh:'帮我安排一个简短的今晚计划',ja:'今夜の簡単なプランを作って',ko:'오늘 저녁 간단한 계획을 짜 줘'},
 voice_soon:{ru:'Голосовой режим скоро появится. Пока можно писать сообщения.',tr:'Sesli görüşme yakında geliyor. Şimdilik mesaj yazabilirsiniz.',en:'Voice conversations are coming soon. For now you can type your messages.',de:'Sprachgespräche kommen bald. Bis dahin können Sie Nachrichten schreiben.',fr:'Les conversations vocales arrivent bientôt. En attendant, vous pouvez écrire vos messages.',es:'Las conversaciones por voz llegarán pronto. Por ahora puedes escribir tus mensajes.',it:'Le conversazioni vocali arriveranno presto. Per ora puoi scrivere i tuoi messaggi.',pt:'As conversas por voz chegam em breve. Por enquanto, você pode escrever suas mensagens.',ar:'المحادثات الصوتية قادمة قريباً. يمكنك الآن كتابة رسائلك.',zh:'语音对话即将推出。目前您可以输入文字消息。',ja:'音声での会話はまもなく利用できます。今はメッセージを入力してください。',ko:'음성 대화는 곧 제공됩니다. 지금은 메시지를 입력해 주세요.'},
 voice:{ru:'Голосом (скоро)',tr:'Sesli (yakında)',en:'Voice (coming soon)',de:'Sprache (bald)',fr:'Voix (bientôt)',es:'Voz (pronto)',it:'Voce (presto)',pt:'Voz (em breve)',ar:'صوت (قريباً)',zh:'语音（即将推出）',ja:'音声（近日公開）',ko:'음성 (곧 제공)'},
 back:{ru:'Назад',tr:'Geri',en:'Back',de:'Zurück',fr:'Retour',es:'Atrás',it:'Indietro',pt:'Voltar',ar:'رجوع',zh:'返回',ja:'戻る',ko:'뒤로'},
 account:{ru:'Аккаунт',tr:'Hesabım',en:'Account',de:'Konto',fr:'Compte',es:'Cuenta',it:'Account',pt:'Conta',ar:'الحساب',zh:'账户',ja:'アカウント',ko:'계정'},
};
export function lt(key:string,lang:Lang){return rows[key]?.[lang]||rows[key]?.en||key}
