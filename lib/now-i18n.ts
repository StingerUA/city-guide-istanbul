import type {Lang} from './model';

/** Words of the "Now" home page, the bottom menu and the full-screen weather, in all 12 app languages. */
const order: Lang[] = ['tr','ru','en','de','fr','es','it','pt','ar','zh','ja','ko'];
type Row = [string,string,string,string,string,string,string,string,string,string,string,string];

const rows = {
 // Bottom menu
 nav_now:['Şimdi','Сейчас','Now','Jetzt','Maintenant','Ahora','Adesso','Agora','الآن','现在','いま','지금'],
 nav_map:['Harita','Карта','Map','Karte','Carte','Mapa','Mappa','Mapa','الخريطة','地图','地図','지도'],
 nav_assistant:['Asistan','Помощник','Assistant','Assistent','Assistant','Asistente','Assistente','Assistente','المساعد','助手','アシスタント','도우미'],
 nav_routes:['Rotalar','Маршруты','Walks','Touren','Balades','Rutas','Percorsi','Percursos','الجولات','路线','散歩','산책'],
 nav_profile:['Profil','Профиль','Profile','Profil','Profil','Perfil','Profilo','Perfil','حسابي','我的','マイページ','내 정보'],
 // Headline
 sunset_in:['Gün batımına {d}','До заката {d}','{d} until sunset','Noch {d} bis Sonnenuntergang','Coucher du soleil dans {d}','{d} para el atardecer','{d} al tramonto','{d} para o pôr do sol','{d} حتى الغروب','距日落{d}','日没まで{d}','일몰까지 {d}'],
 sunrise_in:['Gün doğumuna {d}','До рассвета {d}','{d} until sunrise','Noch {d} bis Sonnenaufgang','Lever du soleil dans {d}','{d} para el amanecer','{d} all’alba','{d} para o nascer do sol','{d} حتى الشروق','距日出{d}','日の出まで{d}','일출까지 {d}'],
 morning:['Günaydın','Доброе утро','Good morning','Guten Morgen','Bonjour','Buenos días','Buongiorno','Bom dia','صباح الخير','早上好','おはようございます','좋은 아침이에요'],
 day:['İyi günler','Добрый день','Good afternoon','Guten Tag','Bon après-midi','Buenas tardes','Buon pomeriggio','Boa tarde','نهارك سعيد','下午好','こんにちは','좋은 오후예요'],
 evening:['İyi akşamlar','Добрый вечер','Good evening','Guten Abend','Bonsoir','Buenas noches','Buonasera','Boa noite','مساء الخير','晚上好','こんばんは','좋은 저녁이에요'],
 clock:['Saat {t}','Сейчас {t}','It’s {t}','Es ist {t} Uhr','Il est {t}','Son las {t}','Sono le {t}','São {t}','الساعة {t}','现在 {t}','現在 {t}','지금 {t}'],
 // Ideas for this hour
 ideas:['Şimdi ne yapsan?','Что делать сейчас','What to do now','Was jetzt?','Que faire maintenant','Qué hacer ahora','Cosa fare adesso','O que fazer agora','ماذا تفعل الآن','现在去哪儿','今、何をする？','지금 뭐 할까요?'],
 ideas_morning:['Sabah ne yapsan?','Что делать утром','What to do in the morning','Was am Morgen?','Que faire demain matin','Qué hacer por la mañana','Cosa fare domattina','O que fazer de manhã','ماذا تفعل صباحاً','早上去哪儿','朝は何をする？','아침에 뭐 할까요?'],
 map_more:['Daha fazla göster','Показать ещё','Show more','Mehr anzeigen','Afficher plus','Mostrar más','Mostra altri','Mostrar mais','عرض المزيد','显示更多','もっと見る','더 보기'],
 more:['Başka fikirler','Другие идеи','Other ideas','Andere Ideen','D’autres idées','Otras ideas','Altre idee','Outras ideias','أفكار أخرى','换一批','ほかの案','다른 추천'],
 sunset_make_it:['Şimdi çıkarsan gün batımına yetişirsin','Выйдете сейчас и успеете к закату','Leave now and you’ll catch the sunset','Jetzt los, dann klappt der Sonnenuntergang','Partez maintenant pour le coucher du soleil','Sal ahora y llegas al atardecer','Parti ora e arrivi per il tramonto','Saia agora e apanha o pôr do sol','انطلق الآن لتلحق بالغروب','现在出发，赶得上日落','今出れば日没に間に合います','지금 출발하면 일몰을 볼 수 있어요'],
 sunset:['Gün batımı için','К закату','For the sunset','Zum Sonnenuntergang','Pour le coucher du soleil','Para el atardecer','Per il tramonto','Para o pôr do sol','لمشهد الغروب','看日落','夕日を見に','일몰 명소'],
 rain_now:['Yağmurdan kaçmak için','Сейчас дождь, здесь есть крыша','It’s raining: here is a roof','Es regnet: hier bleiben Sie trocken','Il pleut : ici, vous êtes à l’abri','Llueve: aquí hay techo','Piove: qui sei al coperto','Está a chover: aqui há abrigo','الجو ممطر: هنا مكان مسقوف','正在下雨，这里可以避雨','雨でも屋根の下','비가 와요, 실내로 가세요'],
 snow_now:['Kardan kaçmak için','Сейчас снег, здесь тепло','It’s snowing: here it’s warm','Es schneit: hier ist es warm','Il neige : ici, il fait chaud','Nieva: aquí se está caliente','Nevica: qui fa caldo','Está a nevar: aqui está quente','الثلج يتساقط: هنا الجو دافئ','正在下雪，这里暖和','雪でも暖かい場所','눈이 와요, 따뜻한 실내로'],
 rain_later:['Saat {t} gibi yağmur başlarsa','Если около {t} пойдёт дождь','If it rains around {t}','Falls es gegen {t} Uhr regnet','S’il pleut vers {t}','Si llueve sobre las {t}','Se piove verso le {t}','Se chover por volta das {t}','إذا أمطرت حوالي {t}','如果{t}左右下雨','{t}ごろ雨が降ったら','{t}쯤 비가 오면'],
 snow_later:['Saat {t} gibi kar başlarsa','Если около {t} пойдёт снег','If it snows around {t}','Falls es gegen {t} Uhr schneit','S’il neige vers {t}','Si nieva sobre las {t}','Se nevica verso le {t}','Se nevar por volta das {t}','إذا تساقط الثلج حوالي {t}','如果{t}左右下雪','{t}ごろ雪が降ったら','{t}쯤 눈이 오면'],
 cold:['Isınmak için','Согреться','To warm up','Zum Aufwärmen','Pour se réchauffer','Para entrar en calor','Per scaldarsi','Para aquecer','للتدفئة','进来暖一暖','暖まりに','몸을 녹이러'],
 heat:['Sıcaktan kaçmak için','Спрятаться от жары','To escape the heat','Raus aus der Hitze','Pour fuir la chaleur','Para huir del calor','Per sfuggire al caldo','Para fugir do calor','للهروب من الحر','躲避炎热','暑さをしのぐ','더위를 피해'],
 for_evening:['Akşam için','На вечер','For this evening','Für den Abend','Pour ce soir','Para esta noche','Per stasera','Para esta noite','لهذا المساء','今晚推荐','今夜のおすすめ','오늘 저녁에'],
 near:['Yakınında','Рядом с вами','Near you','In Ihrer Nähe','Près de vous','Cerca de ti','Vicino a te','Perto de si','بالقرب منك','就在附近','近くのスポット','내 근처'],
 near_hotel:['Otelinin yakınında','Рядом с вашим отелем','Near your hotel','In Hotelnähe','Près de votre hôtel','Cerca de tu hotel','Vicino al tuo hotel','Perto do seu hotel','بالقرب من فندقك','酒店附近','ホテルの近く','호텔 근처'],
 today:['Bugün için','На сегодня','For today','Für heute','Pour aujourd’hui','Para hoy','Per oggi','Para hoje','لهذا اليوم','今日推荐','今日のおすすめ','오늘의 추천'],
 indoors:['Çatı altında','Под крышей','Indoors','Drinnen','À l’abri','Bajo techo','Al coperto','Em espaço coberto','في مكان مغلق','室内','屋内','실내'],
 on_the_way:['Yolunun üstünde','По пути','On the way','Auf dem Weg','Sur le chemin','De camino','Di strada','Pelo caminho','في طريقك','顺路','道すがら','가는 길에'],
 tomorrow:['Sabah için','На утро','For the morning','Für den Morgen','Pour demain matin','Para la mañana','Per domattina','Para a manhã','لصباح الغد','适合早上去','朝のおすすめ','아침에 가기 좋은 곳'],
 tomorrow_rain:['Gün yağışlı görünüyor','День обещают дождливый','A wet day is forecast','Der Tag wird nass','La journée s’annonce pluvieuse','Se espera un día lluvioso','Si prevede una giornata di pioggia','Prevê-se um dia chuvoso','يُتوقع يوم ممطر','预计有雨','雨の予報です','비 예보가 있어요'],
 on_foot:['{d} yürüyüş','{d} пешком','{d} on foot','{d} zu Fuß','{d} à pied','{d} a pie','{d} a piedi','{d} a pé','{d} سيراً','步行{d}','徒歩{d}','도보 {d}'],
 free:['ücretsiz','бесплатно','free','kostenlos','gratuit','gratis','gratis','grátis','مجاناً','免费','無料','무료'],
 ticket:['biletli','по билету','ticket needed','mit Ticket','sur billet','con entrada','con biglietto','com bilhete','بتذكرة','需购票','有料','유료'],
 locate:['Bana yakın olanları göster','Показать рядом со мной','Show what’s near me','Zeigen, was in der Nähe ist','Montrer près de moi','Mostrar cerca de mí','Mostra vicino a me','Mostrar perto de mim','اعرض ما هو قريب مني','显示我附近的地点','近くを表示','내 주변 보기'],
 locate_failed:['Konum alınamadı. Telefon ayarlarından izin verebilirsin.','Не удалось узнать место. Разрешите доступ в настройках телефона.','We couldn’t get your location. You can allow it in the phone settings.','Der Standort ist nicht verfügbar. Sie können ihn in den Einstellungen erlauben.','Position introuvable. Vous pouvez l’autoriser dans les réglages.','No pudimos ver tu ubicación. Puedes permitirla en los ajustes.','Posizione non disponibile. Puoi consentirla nelle impostazioni.','Não foi possível obter a localização. Pode permiti-la nas definições.','تعذر تحديد موقعك. يمكنك السماح به من إعدادات الهاتف.','无法获取位置，可在手机设置中允许。','現在地を取得できません。端末の設定で許可できます。','위치를 확인할 수 없어요. 휴대폰 설정에서 허용할 수 있어요.'],
 taxi_price:['Taksi ne tutar?','Цена такси','Taxi price','Taxipreis','Prix du taxi','Precio del taxi','Prezzo del taxi','Preço do táxi','أجرة التاكسي','打车价格','タクシー料金','택시 요금'],
 to_hotel:['Otele dön','Обратно в отель','Back to the hotel','Zurück zum Hotel','Retour à l’hôtel','Volver al hotel','Torna in hotel','Voltar ao hotel','العودة إلى الفندق','回酒店','ホテルへ戻る','호텔로 돌아가기'],
 routes_title:['Sesli yürüyüşler','Аудиопрогулки','Audio walks','Audiotouren','Balades audio','Paseos con audio','Passeggiate audio','Passeios áudio','جولات صوتية','语音漫步','音声散歩','오디오 산책'],
 routes_locked:['Beş yürüyüş, üç inanç: durağa yaklaşınca hikâye kendiliğinden başlar. Rotaları görmek için kayıt ol, ücretsiz.','Пять прогулок, три веры: рассказ включается сам, когда вы подходите к месту. Зарегистрируйтесь, чтобы увидеть маршруты. Это бесплатно.','Five walks, three faiths: the story starts by itself when you reach a stop. Sign up to see the routes, it’s free.','Fünf Touren, drei Religionen: Die Geschichte startet von selbst, wenn Sie am Halt sind. Registrieren Sie sich kostenlos, um die Routen zu sehen.','Cinq balades, trois religions : le récit démarre tout seul à l’arrivée. Inscrivez-vous gratuitement pour voir les parcours.','Cinco paseos, tres religiones: el relato empieza solo al llegar. Regístrate gratis para ver las rutas.','Cinque passeggiate, tre fedi: il racconto parte da solo quando arrivi. Registrati gratis per vedere i percorsi.','Cinco passeios, três religiões: a história começa sozinha ao chegar. Registe-se grátis para ver os percursos.','خمس جولات وثلاث ديانات: تبدأ القصة وحدها عند وصولك. سجّل مجاناً لرؤية المسارات.','五条漫步路线，三种信仰：走近站点，故事自动开始。免费注册即可查看路线。','5つの散歩、3つの信仰。地点に近づくと物語が自動で始まります。無料登録でルートを表示。','다섯 산책, 세 종교. 장소에 다가가면 이야기가 저절로 시작돼요. 무료 가입 후 경로를 볼 수 있어요.'],
 // Weather
 weather:['Hava durumu','Погода','Weather','Wetter','Météo','El tiempo','Meteo','Meteorologia','الطقس','天气','天気','날씨'],
 back:['Geri','Назад','Back','Zurück','Retour','Atrás','Indietro','Voltar','رجوع','返回','戻る','뒤로'],
 feels:['Hissedilen {v}','Ощущается как {v}','Feels like {v}','Gefühlt {v}','Ressenti {v}','Sensación de {v}','Percepiti {v}','Sensação de {v}','المحسوسة {v}','体感 {v}','体感 {v}','체감 {v}'],
 hourly:['Saat saat','По часам','Hour by hour','Stunde für Stunde','Heure par heure','Hora a hora','Ora per ora','Hora a hora','ساعة بساعة','逐小时','1時間ごと','시간별'],
 week:['7 günlük tahmin','Прогноз на 7 дней','7-day forecast','7-Tage-Vorhersage','Prévisions sur 7 jours','Previsión de 7 días','Previsioni a 7 giorni','Previsão para 7 dias','توقعات 7 أيام','7天预报','7日間の予報','7일 예보'],
 now:['Şimdi','Сейчас','Now','Jetzt','Maint.','Ahora','Adesso','Agora','الآن','现在','いま','지금'],
 today_short:['Bugün','Сегодня','Today','Heute','Aujourd’hui','Hoy','Oggi','Hoje','اليوم','今天','今日','오늘'],
 rain_start:['Yağmur {t} gibi başlayacak','Дождь начнётся около {t}','Rain expected around {t}','Regen ab etwa {t} Uhr','Pluie vers {t}','Lluvia sobre las {t}','Pioggia verso le {t}','Chuva por volta das {t}','مطر متوقع حوالي {t}','预计{t}左右下雨','{t}ごろから雨','{t}쯤 비가 시작돼요'],
 rain_stop:['Yağmur {t} gibi duracak','Дождь закончится около {t}','Rain should stop around {t}','Der Regen endet gegen {t} Uhr','La pluie cessera vers {t}','La lluvia parará sobre las {t}','La pioggia finirà verso le {t}','A chuva deve parar por volta das {t}','يتوقف المطر حوالي {t}','雨预计{t}左右停','雨は{t}ごろにやみます','비는 {t}쯤 그쳐요'],
 rain_long:['Yağmur bütün gün sürecek','Дождь идёт и в ближайшие сутки не прекратится','Rain for the next 24 hours','Regen in den nächsten 24 Stunden','Pluie pendant les prochaines 24 heures','Lluvia durante las próximas 24 horas','Pioggia per le prossime 24 ore','Chuva nas próximas 24 horas','مطر خلال الساعات الـ24 القادمة','未来24小时持续有雨','今後24時間は雨が続きます','앞으로 24시간 비가 이어져요'],
 snow_start:['Kar {t} gibi başlayacak','Снег начнётся около {t}','Snow expected around {t}','Schnee ab etwa {t} Uhr','Neige vers {t}','Nieve sobre las {t}','Neve verso le {t}','Neve por volta das {t}','ثلوج متوقعة حوالي {t}','预计{t}左右下雪','{t}ごろから雪','{t}쯤 눈이 시작돼요'],
 snow_stop:['Kar {t} gibi duracak','Снег закончится около {t}','Snow should stop around {t}','Der Schneefall endet gegen {t} Uhr','La neige cessera vers {t}','La nieve parará sobre las {t}','La neve finirà verso le {t}','A neve deve parar por volta das {t}','يتوقف الثلج حوالي {t}','雪预计{t}左右停','雪は{t}ごろにやみます','눈은 {t}쯤 그쳐요'],
 snow_long:['Kar bütün gün sürecek','Снег идёт и в ближайшие сутки не прекратится','Snow for the next 24 hours','Schnee in den nächsten 24 Stunden','Neige pendant les prochaines 24 heures','Nieve durante las próximas 24 horas','Neve per le prossime 24 ore','Neve nas próximas 24 horas','ثلوج خلال الساعات الـ24 القادمة','未来24小时持续降雪','今後24時間は雪が続きます','앞으로 24시간 동안 눈이 계속 내려요'],
 dry:['24 saat içinde yağış beklenmiyor','В ближайшие сутки без осадков','No rain in the next 24 hours','Kein Regen in den nächsten 24 Stunden','Pas de pluie dans les 24 heures','Sin lluvia en las próximas 24 horas','Niente pioggia nelle prossime 24 ore','Sem chuva nas próximas 24 horas','لا أمطار خلال 24 ساعة','未来24小时无雨','今後24時間は雨の心配なし','24시간 동안 비 소식 없음'],
 part_0:['Gece','Ночь','Night','Nacht','Nuit','Noche','Notte','Noite','الليل','凌晨','未明','밤'],
 part_1:['Sabah','Утро','Morning','Morgen','Matin','Mañana','Mattina','Manhã','الصباح','上午','朝','아침'],
 part_2:['Öğleden sonra','День','Afternoon','Nachmittag','Après-midi','Tarde','Pomeriggio','Tarde','بعد الظهر','下午','昼','오후'],
 part_3:['Akşam','Вечер','Evening','Abend','Soir','Noche','Sera','Noite','المساء','晚上','夜','저녁'],
 wind:['Rüzgâr','Ветер','Wind','Wind','Vent','Viento','Vento','Vento','الرياح','风','風','바람'],
 wind_from:['{d} yönünden','ветер {d}','from the {d}','aus {d}','secteur {d}','del {d}','da {d}','de {d}','من {d}','{d}风','{d}の風','{d}풍'],
 compass:['K,KD,D,GD,G,GB,B,KB','С,СВ,В,ЮВ,Ю,ЮЗ,З,СЗ','N,NE,E,SE,S,SW,W,NW','N,NO,O,SO,S,SW,W,NW','N,NE,E,SE,S,SO,O,NO','N,NE,E,SE,S,SO,O,NO','N,NE,E,SE,S,SO,O,NO','N,NE,E,SE,S,SO,O,NO','الشمال,الشمال الشرقي,الشرق,الجنوب الشرقي,الجنوب,الجنوب الغربي,الغرب,الشمال الغربي','北,东北,东,东南,南,西南,西,西北','北,北東,東,南東,南,南西,西,北西','북,북동,동,남동,남,남서,서,북서'],
 humidity:['Nem','Влажность','Humidity','Luftfeuchte','Humidité','Humedad','Umidità','Humidade','الرطوبة','湿度','湿度','습도'],
 dew:['Çiy noktası {v}','Точка росы {v}','Dew point {v}','Taupunkt {v}','Point de rosée {v}','Punto de rocío {v}','Punto di rugiada {v}','Ponto de orvalho {v}','نقطة الندى {v}','露点 {v}','露点 {v}','이슬점 {v}'],
 uv:['UV indeksi','УФ-индекс','UV index','UV-Index','Indice UV','Índice UV','Indice UV','Índice UV','مؤشر الأشعة','紫外线指数','UV指数','자외선 지수'],
 uv_0:['Düşük','Низкий','Low','Niedrig','Faible','Bajo','Basso','Baixo','منخفض','弱','弱い','낮음'],
 uv_1:['Orta, öğlen gölge iyi olur','Средний, в полдень лучше в тени','Moderate, find shade at noon','Mäßig, mittags in den Schatten','Modéré, ombre conseillée à midi','Moderado, busca sombra a mediodía','Moderato, ombra a mezzogiorno','Moderado, procure sombra ao meio-dia','متوسط، الظل أفضل ظهراً','中等，中午宜避晒','中程度、昼は日陰へ','보통, 한낮엔 그늘로'],
 uv_2:['Yüksek, güneş kremi sür','Высокий, нужен крем','High, use sunscreen','Hoch, Sonnencreme nehmen','Élevé, crème solaire','Alto, usa protector solar','Alto, usa la crema solare','Alto, use protetor solar','مرتفع، استخدم واقي الشمس','强，请涂防晒霜','強い、日焼け止めを','높음, 선크림 필요'],
 uv_3:['Çok yüksek, öğlen güneşten kaçın','Очень высокий, избегайте солнца днём','Very high, avoid the midday sun','Sehr hoch, Mittagssonne meiden','Très élevé, évitez le soleil de midi','Muy alto, evita el sol de mediodía','Molto alto, evita il sole di mezzogiorno','Muito alto, evite o sol do meio-dia','مرتفع جداً، تجنب شمس الظهيرة','很强，避免正午日晒','非常に強い、昼の日差しを避けて','매우 높음, 한낮 햇볕을 피하세요'],
 pressure:['Basınç','Давление','Pressure','Luftdruck','Pression','Presión','Pressione','Pressão','الضغط','气压','気圧','기압'],
 mmhg:['mmHg','мм рт. ст.','mmHg','mmHg','mmHg','mmHg','mmHg','mmHg','mmHg','mmHg','mmHg','mmHg'],
 rain24:['24 saatlik yağış','Осадки за сутки','Rain, next 24 h','Regen, 24 Std.','Pluie, 24 h','Lluvia, 24 h','Pioggia, 24 h','Chuva, 24 h','أمطار 24 ساعة','24小时降水','24時間の降水','24시간 강수'],
 rain_word:['Yağış','Осадки','Rain','Regen','Pluie','Lluvia','Pioggia','Chuva','أمطار','降水','降水','강수'],
 chance:['Olasılık {v}','Вероятность {v}','Chance {v}','Wahrscheinlichkeit {v}','Risque {v}','Probabilidad {v}','Probabilità {v}','Probabilidade {v}','الاحتمال {v}','概率 {v}','確率 {v}','확률 {v}'],
 sun:['Gün doğumu ve batımı','Восход и закат','Sunrise and sunset','Sonnenauf- und -untergang','Lever et coucher du soleil','Amanecer y atardecer','Alba e tramonto','Nascer e pôr do sol','الشروق والغروب','日出日落','日の出・日の入り','일출과 일몰'],
 daylight:['Gündüz {d}','Световой день {d}','Daylight {d}','Tageslicht {d}','Jour {d}','Luz de día {d}','Luce {d}','Luz do dia {d}','النهار {d}','白昼 {d}','日照 {d}','낮 {d}'],
 clouds:['Bulutluluk','Облачность','Cloud cover','Bewölkung','Nuages','Nubosidad','Nuvolosità','Nebulosidade','الغيوم','云量','雲量','구름'],
 fog_v:['Sis {v}','Туман {v}','Fog {v}','Nebel {v}','Brouillard {v}','Niebla {v}','Nebbia {v}','Nevoeiro {v}','ضباب {v}','雾 {v}','霧 {v}','안개 {v}'],
 fog_none:['Sis yok','Тумана нет','No fog','Kein Nebel','Pas de brouillard','Sin niebla','Niente nebbia','Sem nevoeiro','لا ضباب','无雾','霧なし','안개 없음'],
 moon:['Ay','Луна','Moon','Mond','Lune','Luna','Luna','Lua','القمر','月相','月','달'],
 moon_names:['Yeni ay|Hilal|İlk dördün|Şişkin ay|Dolunay|Şişkin ay|Son dördün|Hilal','Новолуние|Растущий серп|Первая четверть|Растущая луна|Полнолуние|Убывающая луна|Последняя четверть|Убывающий серп','New moon|Waxing crescent|First quarter|Waxing gibbous|Full moon|Waning gibbous|Last quarter|Waning crescent','Neumond|Zunehmende Sichel|Erstes Viertel|Zunehmender Mond|Vollmond|Abnehmender Mond|Letztes Viertel|Abnehmende Sichel','Nouvelle lune|Premier croissant|Premier quartier|Gibbeuse croissante|Pleine lune|Gibbeuse décroissante|Dernier quartier|Dernier croissant','Luna nueva|Luna creciente|Cuarto creciente|Gibosa creciente|Luna llena|Gibosa menguante|Cuarto menguante|Luna menguante','Luna nuova|Falce crescente|Primo quarto|Gibbosa crescente|Luna piena|Gibbosa calante|Ultimo quarto|Falce calante','Lua nova|Lua crescente|Quarto crescente|Gibosa crescente|Lua cheia|Gibosa minguante|Quarto minguante|Lua minguante','محاق|هلال متزايد|تربيع أول|أحدب متزايد|بدر|أحدب متناقص|تربيع أخير|هلال متناقص','新月|蛾眉月|上弦月|盈凸月|满月|亏凸月|下弦月|残月','新月|三日月|上弦の月|十三夜月|満月|寝待月|下弦の月|有明月','삭|초승달|상현달|차오르는 달|보름달|기우는 달|하현달|그믐달'],
 updated:['Güncellendi: {t}','Обновлено в {t}','Updated {t}','Stand: {t} Uhr','Mis à jour à {t}','Actualizado a las {t}','Aggiornato alle {t}','Atualizado às {t}','آخر تحديث {t}','更新于 {t}','{t} 更新','{t} 업데이트'],
 details:['Ayrıntılar','Подробнее','Details','Details','Détails','Detalles','Dettagli','Detalhes','التفاصيل','详情','詳細','자세히'],
 // Conditions
 c_clear:['Açık','Ясно','Clear','Klar','Dégagé','Despejado','Sereno','Céu limpo','صافٍ','晴','快晴','맑음'],
 c_fair:['Az bulutlu','Малооблачно','Mostly clear','Meist klar','Peu nuageux','Poco nuboso','Poco nuvoloso','Pouco nublado','غائم قليلاً','晴间少云','晴れ','대체로 맑음'],
 c_partly:['Parçalı bulutlu','Переменная облачность','Partly cloudy','Teils bewölkt','Partiellement nuageux','Parcialmente nuboso','Parzialmente nuvoloso','Parcialmente nublado','غائم جزئياً','多云间晴','晴れ時々曇り','구름 조금'],
 c_cloudy:['Bulutlu','Облачно','Cloudy','Bewölkt','Nuageux','Nublado','Nuvoloso','Nublado','غائم','阴','曇り','흐림'],
 c_fog:['Sisli','Туман','Fog','Nebel','Brouillard','Niebla','Nebbia','Nevoeiro','ضباب','有雾','霧','안개'],
 c_rain_1:['Hafif yağmur','Небольшой дождь','Light rain','Leichter Regen','Pluie faible','Lluvia débil','Pioggia leggera','Chuva fraca','مطر خفيف','小雨','小雨','약한 비'],
 c_rain_2:['Yağmur','Дождь','Rain','Regen','Pluie','Lluvia','Pioggia','Chuva','مطر','中雨','雨','비'],
 c_rain_3:['Kuvvetli yağmur','Сильный дождь','Heavy rain','Starker Regen','Forte pluie','Lluvia fuerte','Pioggia forte','Chuva forte','مطر غزير','大雨','強い雨','강한 비'],
 c_sleet:['Karla karışık yağmur','Дождь со снегом','Sleet','Schneeregen','Neige fondue','Aguanieve','Nevischio','Água-neve','مطر ممزوج بالثلج','雨夹雪','みぞれ','진눈깨비'],
 c_snow_1:['Hafif kar','Небольшой снег','Light snow','Leichter Schneefall','Neige faible','Nieve débil','Neve leggera','Neve fraca','ثلج خفيف','小雪','小雪','약한 눈'],
 c_snow_2:['Kar','Снег','Snow','Schneefall','Neige','Nieve','Neve','Neve','ثلج','中雪','雪','눈'],
 c_snow_3:['Yoğun kar','Сильный снег','Heavy snow','Starker Schneefall','Fortes chutes de neige','Nieve intensa','Neve intensa','Neve forte','ثلج كثيف','大雪','大雪','많은 눈'],
 c_thunder:['Gök gürültülü fırtına','Гроза','Thunderstorm','Gewitter','Orage','Tormenta','Temporale','Trovoada','عاصفة رعدية','雷雨','雷雨','뇌우'],
} satisfies Record<string,Row>;

export type NowWord=keyof typeof rows;
export const nowWords=rows as Record<NowWord,Row>;
export function nt(key:NowWord,lang:Lang,values:Record<string,string|number>={}){
 const text=nowWords[key][Math.max(0,order.indexOf(lang))];
 return text.replace(/\{(\w+)\}/g,(all,name)=>name in values?String(values[name]):all);
}

const tag=(lang:Lang)=>lang==='zh'?'zh-CN':lang==='ar'?'ar-u-nu-latn':lang==='en'?'en-GB':lang;
/** "45 минут", "1 ч 20 мин": the browser knows the plural forms. */
export function duration(minutes:number,lang:Lang,style:'long'|'short'='long'){
 const unit=(n:number,name:'hour'|'minute',s:'long'|'short')=>new Intl.NumberFormat(tag(lang),{style:'unit',unit:name,unitDisplay:s}).format(n);
 const m=Math.max(1,Math.round(minutes));
 if(m<60)return unit(m,'minute',style);
 return unit(Math.floor(m/60),'hour',m%60?'short':style)+(m%60?' '+unit(m%60,'minute','short'):'');
}
/** Time of day in Türkiye, always with 24 hours. */
export const clock=(t:number,lang:Lang)=>new Intl.DateTimeFormat(tag(lang),{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t);
export const degrees=(v:number)=>{const n=Math.round(v);return (n<0?'−'+-n:String(n))+'°'};
export const percent=(v:number,lang:Lang)=>new Intl.NumberFormat(tag(lang),{style:'percent',maximumFractionDigits:0}).format(v/100);
export const decimal=(v:number,lang:Lang,digits=1)=>new Intl.NumberFormat(tag(lang),{maximumFractionDigits:digits}).format(v);
export const millimetres=(v:number,lang:Lang)=>new Intl.NumberFormat(tag(lang),{style:'unit',unit:'millimeter',maximumFractionDigits:v<10?1:0}).format(v);
export const intlTag=tag;
