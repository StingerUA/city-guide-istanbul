import type {AppNotification,Lang} from './model';

/** Notification texts in all 12 app languages. Order: ru, tr, en, de, fr, es, it, pt, ar, zh, ja, ko. */
const order:Lang[]=['ru','tr','en','de','fr','es','it','pt','ar','zh','ja','ko'];
type Row=[string,string,string,string,string,string,string,string,string,string,string,string];
const rows:Record<string,Row>={
 notifications:['Уведомления','Bildirimler','Notifications','Benachrichtigungen','Notifications','Notificaciones','Notifiche','Notificações','الإشعارات','通知','お知らせ','알림'],
 unread:['Непрочитанных: {n}','{n} okunmamış bildirim','{n} unread','{n} ungelesen','{n} non lue(s)','{n} sin leer','{n} non lette','{n} não lidas','{n} غير مقروءة','{n} 条未读','未読 {n} 件','읽지 않음 {n}개'],
 empty:['Пока нет уведомлений','Henüz bildirim yok','No notifications yet','Noch keine Benachrichtigungen','Aucune notification pour le moment','Aún no hay notificaciones','Ancora nessuna notifica','Ainda não há notificações','لا توجد إشعارات بعد','暂无通知','お知らせはまだありません','아직 알림이 없습니다'],
 empty_hint:['Здесь появятся подтверждения бронирований, ответы поддержки и новости City Guide.','Rezervasyon onayları, destek yanıtları ve City Guide duyuruları burada görünür.','Booking confirmations, support replies and City Guide news will appear here.','Hier erscheinen Buchungsbestätigungen, Antworten des Supports und Neuigkeiten von City Guide.','Les confirmations de réservation, les réponses du support et les nouvelles de City Guide apparaîtront ici.','Aquí verás confirmaciones de reserva, respuestas de soporte y novedades de City Guide.','Qui compariranno conferme di prenotazione, risposte dell’assistenza e novità di City Guide.','Aqui aparecerão confirmações de reserva, respostas do suporte e novidades do City Guide.','ستظهر هنا تأكيدات الحجز وردود الدعم وأخبار City Guide.','预订确认、客服回复和 City Guide 新闻会显示在这里。','予約の確定、サポートからの返信、City Guide のお知らせがここに表示されます。','예약 확정, 고객지원 답변, City Guide 소식이 여기에 표시됩니다.'],
 settings:['Настройки уведомлений','Bildirim ayarları','Notification settings','Benachrichtigungseinstellungen','Paramètres des notifications','Ajustes de notificaciones','Impostazioni notifiche','Configurações de notificações','إعدادات الإشعارات','通知设置','通知設定','알림 설정'],
 settings_hint:['Выберите, о чём сообщать.','Hangi bildirimleri almak istediğinizi seçin.','Choose what you want to hear about.','Wählen Sie, worüber Sie informiert werden möchten.','Choisissez ce dont vous voulez être informé.','Elige sobre qué quieres recibir avisos.','Scegli di cosa vuoi essere avvisato.','Escolha sobre o que quer ser avisado.','اختر ما تريد أن تُبلَّغ به.','选择您想接收的通知。','受け取るお知らせを選んでください。','받고 싶은 알림을 선택하세요.'],
 recent:['Последние уведомления','Son bildirimler','Recent notifications','Letzte Benachrichtigungen','Notifications récentes','Notificaciones recientes','Notifiche recenti','Notificações recentes','أحدث الإشعارات','最近的通知','最近のお知らせ','최근 알림'],
 show_all:['Показать все','Tümünü göster','Show all','Alle anzeigen','Tout afficher','Ver todas','Mostra tutte','Ver todas','عرض الكل','查看全部','すべて表示','모두 보기'],
 pref_booking:['Бронирования','Rezervasyonlar','Bookings','Buchungen','Réservations','Reservas','Prenotazioni','Reservas','الحجوزات','预订','予約','예약'],
 pref_booking_hint:['Подтверждение, отмена и завершение','Onay, iptal ve tamamlanma','Confirmed, cancelled or completed','Bestätigt, storniert oder abgeschlossen','Confirmée, annulée ou terminée','Confirmada, cancelada o completada','Confermata, annullata o completata','Confirmada, cancelada ou concluída','التأكيد أو الإلغاء أو الاكتمال','确认、取消或完成','確定・キャンセル・完了','확정, 취소 또는 완료'],
 pref_support:['Ответы поддержки','Destek yanıtları','Support replies','Antworten des Supports','Réponses du support','Respuestas de soporte','Risposte dell’assistenza','Respostas do suporte','ردود الدعم','客服回复','サポートからの返信','고객지원 답변'],
 pref_support_hint:['Ответ на ваше обращение','Talebinize gelen yanıt','When we answer your message','Wenn wir auf Ihre Nachricht antworten','Quand nous répondons à votre message','Cuando respondemos a tu mensaje','Quando rispondiamo al tuo messaggio','Quando respondemos à sua mensagem','عندما نرد على رسالتك','我们回复您的消息时','お問い合わせへの返信','문의에 답변이 오면'],
 pref_review:['Ответы на отзывы','Yorum yanıtları','Review replies','Antworten auf Bewertungen','Réponses aux avis','Respuestas a reseñas','Risposte alle recensioni','Respostas às avaliações','الردود على التقييمات','评价回复','レビューへの返信','리뷰 답변'],
 pref_review_hint:['Заведение ответило на ваш отзыв','İşletme yorumunuza yanıt verdiğinde','When a place answers your review','Wenn ein Ort auf Ihre Bewertung antwortet','Quand un lieu répond à votre avis','Cuando un lugar responde a tu reseña','Quando un locale risponde alla tua recensione','Quando um local responde à sua avaliação','عندما يرد مكان على تقييمك','商家回复您的评价时','お店がレビューに返信したとき','장소가 리뷰에 답변하면'],
 pref_news:['Новости и объявления','Haberler ve duyurular','News and announcements','Neuigkeiten und Ankündigungen','Actualités et annonces','Novedades y anuncios','Novità e annunci','Novidades e anúncios','الأخبار والإعلانات','新闻与公告','ニュースとお知らせ','소식 및 공지'],
 pref_news_hint:['Новые города, места и акции City Guide','Yeni şehirler, mekanlar ve City Guide fırsatları','New cities, places and City Guide offers','Neue Städte, Orte und Angebote von City Guide','Nouvelles villes, lieux et offres City Guide','Nuevas ciudades, lugares y ofertas de City Guide','Nuove città, luoghi e offerte di City Guide','Novas cidades, locais e ofertas do City Guide','مدن وأماكن وعروض جديدة من City Guide','City Guide 的新城市、新地点和优惠','新しい都市・スポット・City Guide のキャンペーン','새 도시, 장소, City Guide 혜택'],
 booking_confirmed:['Бронирование подтверждено','Rezervasyonunuz onaylandı','Your booking is confirmed','Ihre Buchung ist bestätigt','Votre réservation est confirmée','Tu reserva está confirmada','La tua prenotazione è confermata','Sua reserva foi confirmada','تم تأكيد حجزك','您的预订已确认','予約が確定しました','예약이 확정되었습니다'],
 booking_cancelled:['Бронирование отменено','Rezervasyonunuz iptal edildi','Your booking was cancelled','Ihre Buchung wurde storniert','Votre réservation a été annulée','Tu reserva fue cancelada','La tua prenotazione è stata annullata','Sua reserva foi cancelada','تم إلغاء حجزك','您的预订已取消','予約がキャンセルされました','예약이 취소되었습니다'],
 booking_completed:['Визит завершён — оставьте отзыв','Ziyaretiniz tamamlandı — yorum bırakın','Visit completed — leave a review','Besuch abgeschlossen – schreiben Sie eine Bewertung','Visite terminée — laissez un avis','Visita completada: deja una reseña','Visita completata: lascia una recensione','Visita concluída — deixe uma avaliação','اكتملت الزيارة — اترك تقييماً','到访已完成——欢迎评价','来店が完了しました。レビューを書きましょう','방문 완료 — 리뷰를 남겨 주세요'],
 review_reply:['Ответ на ваш отзыв','Yorumunuza yanıt geldi','New reply to your review','Neue Antwort auf Ihre Bewertung','Nouvelle réponse à votre avis','Nueva respuesta a tu reseña','Nuova risposta alla tua recensione','Nova resposta à sua avaliação','رد جديد على تقييمك','您的评价有新回复','レビューに返信がありました','리뷰에 새 답변이 있습니다'],
 review_hidden:['Ваш отзыв скрыт модератором','Yorumunuz moderatör tarafından gizlendi','Your review was hidden by a moderator','Ihre Bewertung wurde von der Moderation ausgeblendet','Votre avis a été masqué par la modération','Un moderador ocultó tu reseña','La tua recensione è stata nascosta dalla moderazione','Sua avaliação foi ocultada pela moderação','أخفى المشرف تقييمك','您的评价已被管理员隐藏','レビューがモデレーターにより非表示になりました','관리자가 리뷰를 숨겼습니다'],
 support_reply:['Поддержка ответила','Destek ekibi yanıt verdi','Support replied','Der Support hat geantwortet','Le support a répondu','Soporte respondió','L’assistenza ha risposto','O suporte respondeu','رد فريق الدعم','客服已回复','サポートから返信がありました','고객지원에서 답변했습니다'],
 support_resolved:['Обращение решено','Destek talebiniz çözüldü','Your request is resolved','Ihr Anliegen ist gelöst','Votre demande est résolue','Tu solicitud está resuelta','La tua richiesta è risolta','Sua solicitação foi resolvida','تم حل طلبك','您的请求已解决','お問い合わせは解決済みです','문의가 해결되었습니다'],
 partner_approved:['Заявка партнёра одобрена','İş ortağı başvurunuz onaylandı','Your partner application was approved','Ihre Partnerbewerbung wurde angenommen','Votre demande de partenariat est acceptée','Tu solicitud de socio fue aprobada','La tua candidatura come partner è stata approvata','Sua solicitação de parceiro foi aprovada','تمت الموافقة على طلب الشراكة','您的合作伙伴申请已通过','パートナー申請が承認されました','파트너 신청이 승인되었습니다'],
 partner_rejected:['Заявка партнёра отклонена','İş ortağı başvurunuz reddedildi','Your partner application was declined','Ihre Partnerbewerbung wurde abgelehnt','Votre demande de partenariat est refusée','Tu solicitud de socio fue rechazada','La tua candidatura come partner è stata respinta','Sua solicitação de parceiro foi recusada','تم رفض طلب الشراكة','您的合作伙伴申请未通过','パートナー申請は承認されませんでした','파트너 신청이 거절되었습니다'],
 partner_open:['Открыть панель партнёра','İş ortağı paneline git','Open the partner panel','Partnerbereich öffnen','Ouvrir l’espace partenaire','Abrir el panel de socios','Apri il pannello partner','Abrir o painel de parceiros','افتح لوحة الشريك','打开合作伙伴面板','パートナー画面を開く','파트너 패널 열기'],
 news:['Новости City Guide','City Guide duyurusu','City Guide news','Neuigkeiten von City Guide','Actualités City Guide','Novedades de City Guide','Novità di City Guide','Novidades do City Guide','أخبار City Guide','City Guide 新闻','City Guide からのお知らせ','City Guide 소식'],
 new:['Новое','Yeni','New','Neu','Nouveau','Nuevo','Nuovo','Novo','جديد','新','新着','새 알림'],
 close:['Закрыть','Kapat','Close','Schließen','Fermer','Cerrar','Chiudi','Fechar','إغلاق','关闭','閉じる','닫기'],
};
const index=Object.fromEntries(order.map((l,i)=>[l,i])) as Record<Lang,number>;

export function nt(key:string,lang:Lang,vars:Record<string,string|number>={}):string{
 const row=rows[key];
 if(!row)return key;
 let s=row[index[lang]??2]||row[2];
 for(const [k,v] of Object.entries(vars))s=s.replaceAll('{'+k+'}',String(v));
 return s;
}
const pick=(t:Partial<Record<Lang,string>>|undefined,lang:Lang)=>t?.[lang]||t?.en||t?.tr||Object.values(t||{}).find(Boolean)||'';

export function notificationTitle(n:AppNotification,lang:Lang){
 return n.kind==='news'?pick(n.title,lang)||nt('news',lang):nt(n.event,lang);
}
/** Second line: the place and time, the reply text, or the announcement text. */
export function notificationBody(n:AppNotification,lang:Lang){
 if(n.kind==='news')return pick(n.body,lang);
 if(n.kind==='booking'){
  let when='';
  if(n.date){const d=new Date(n.date+'T12:00:00Z');if(!isNaN(d.getTime()))when=new Intl.DateTimeFormat(lang,{day:'numeric',month:'short'}).format(d)}
  return [n.venueName,[when,n.time].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
 }
 if(n.kind==='review')return [n.venueName,n.text?'“'+n.text+'”':''].filter(Boolean).join(' · ');
 return n.text||'';
}
export function timeAgo(iso:string,lang:Lang,now=Date.now()){
 const t=Date.parse(iso);if(!Number.isFinite(t))return '';
 // A clock slightly behind the server must not show "in 2 minutes": anything ahead counts as now.
 const s=Math.min(0,Math.round((t-now)/1000)),f=new Intl.RelativeTimeFormat(lang,{numeric:'auto'});
 const abs=Math.abs(s);
 if(abs<60)return f.format(0,'second');
 if(abs<3600)return f.format(Math.round(s/60),'minute');
 if(abs<86400)return f.format(Math.round(s/3600),'hour');
 if(abs<86400*7)return f.format(Math.round(s/86400),'day');
 return new Intl.DateTimeFormat(lang,{day:'numeric',month:'short'}).format(new Date(t));
}
