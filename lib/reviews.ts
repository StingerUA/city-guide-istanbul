import type {Lang,Review} from './model';

export const REVIEW_PHOTOS=5,REVIEW_TEXT=2000;
/** Reviews everyone sees: hidden ones do not count. */
export const visibleReviews=(all:readonly Review[],venueId:string)=>all.filter(r=>r.venueId===venueId&&r.status!=='hidden');
export function rating(list:readonly Pick<Review,'rating'>[]){
 const stars=[0,0,0,0,0];for(const r of list)stars[Math.min(5,Math.max(1,Math.round(r.rating)))-1]++;
 return {count:list.length,average:list.length?list.reduce((n,r)=>n+r.rating,0)/list.length:0,stars};
}
/** "Anna Petrova" → "Anna P.": the full name of a traveller stays private. */
export function shortName(name:string){
 const [first='',...rest]=name.trim().split(/\s+/),last=rest.at(-1);
 return (last?first+' '+[...last][0].toLocaleUpperCase('tr')+'.':first).slice(0,60)||'City Guide';
}

type Row=[string,string,string,string,string,string,string,string,string,string,string,string];
const order:Lang[]=['tr','ru','en','de','fr','es','it','pt','ar','zh','ja','ko'];
export const reviewWords={
 write:['Yorum yaz','Оставить отзыв','Write a review','Bewertung schreiben','Écrire un avis','Escribir una reseña','Scrivi una recensione','Escrever avaliação','اكتب تقييمًا','写评价','レビューを書く','리뷰 쓰기'],
 mine:['Senin yorumun','Ваш отзыв','Your review','Ihre Bewertung','Votre avis','Tu reseña','La tua recensione','A sua avaliação','تقييمك','我的评价','あなたのレビュー','내 리뷰'],
 edit:['Düzenle','Изменить','Edit','Bearbeiten','Modifier','Editar','Modifica','Editar','تعديل','修改','編集','수정'],
 remove:['Sil','Удалить','Delete','Löschen','Supprimer','Eliminar','Elimina','Eliminar','حذف','删除','削除','삭제'],
 remove_sure:['Yorumu sil?','Удалить отзыв?','Delete the review?','Bewertung löschen?','Supprimer l’avis ?','¿Eliminar la reseña?','Eliminare la recensione?','Eliminar a avaliação?','حذف التقييم؟','删除评价？','レビューを削除しますか？','리뷰를 삭제할까요?'],
 stars:['Kaç yıldız verirsin?','Сколько звёзд поставите?','How many stars?','Wie viele Sterne?','Combien d’étoiles ?','¿Cuántas estrellas?','Quante stelle?','Quantas estrelas?','كم نجمة تعطيه؟','打几颗星？','星はいくつ？','별점은 몇 개인가요?'],
 text:['Nasıldı? Neyi beğendin, neyi beğenmedin?','Как всё прошло? Что понравилось, а что нет?','How was it? What was good and what was not?','Wie war es? Was war gut, was nicht?','Comment c’était ? Le bon et le moins bon','¿Qué tal fue? Lo bueno y lo malo','Com’è andata? Cosa ti è piaciuto e cosa no?','Como foi? O que gostou e o que não gostou?','كيف كانت التجربة؟ ما الذي أعجبك وما الذي لم يعجبك؟','体验如何？哪里好，哪里不好？','いかがでしたか？良かった点、気になった点','어땠나요? 좋았던 점과 아쉬웠던 점'],
 optional:['Yazmak ve fotoğraf eklemek isteğe bağlı','Текст и фото по желанию','Text and photos are optional','Text und Fotos sind freiwillig','Texte et photos facultatifs','El texto y las fotos son opcionales','Testo e foto sono facoltativi','Texto e fotos são opcionais','النص والصور اختيارية','文字和照片可选填','文章と写真は任意です','글과 사진은 선택 사항이에요'],
 add_photo:['Fotoğraf ekle','Добавить фото','Add a photo','Foto hinzufügen','Ajouter une photo','Añadir foto','Aggiungi foto','Adicionar foto','أضف صورة','添加照片','写真を追加','사진 추가'],
 remove_photo:['Fotoğrafı kaldır','Убрать фото','Remove the photo','Foto entfernen','Retirer la photo','Quitar foto','Rimuovi foto','Remover foto','إزالة الصورة','移除照片','写真を外す','사진 제거'],
 photo:['Fotoğraf {n}','Фото {n}','Photo {n}','Foto {n}','Photo {n}','Foto {n}','Foto {n}','Foto {n}','الصورة {n}','照片{n}','写真{n}','사진 {n}'],
 publish:['Yayınla','Опубликовать','Publish','Veröffentlichen','Publier','Publicar','Pubblica','Publicar','نشر','发布','投稿する','등록'],
 published:['Yorumun yayında, teşekkürler!','Отзыв опубликован, спасибо!','Your review is live, thank you!','Ihre Bewertung ist online, danke!','Votre avis est en ligne, merci !','Tu reseña está publicada, ¡gracias!','La recensione è online, grazie!','A avaliação foi publicada, obrigado!','نُشر تقييمك، شكرًا!','评价已发布，谢谢！','投稿しました。ありがとうございます！','리뷰가 등록되었어요. 감사합니다!'],
 first:['Henüz yorum yok. İlk yorumu sen yaz.','Отзывов пока нет. Напишите первый.','No reviews yet. Write the first one.','Noch keine Bewertungen. Schreiben Sie die erste.','Aucun avis. Écrivez le premier.','Aún no hay reseñas. Escribe la primera.','Nessuna recensione. Scrivi la prima.','Ainda não há avaliações. Escreva a primeira.','لا توجد تقييمات بعد. كن أول من يكتب.','暂无评价，来写第一条吧。','まだレビューがありません。最初の一件をどうぞ。','아직 리뷰가 없어요. 첫 리뷰를 써 보세요.'],
 visited:['Rezervasyonla geldi','Был по брони','Visited with a booking','Mit Buchung besucht','Venu avec réservation','Visitó con reserva','Visita con prenotazione','Visitou com reserva','زار بحجز','已预订到访','予約して訪問','예약 후 방문'],
 hidden:['Yönetici bu yorumu gizledi. Yalnızca sen görüyorsun.','Администратор скрыл этот отзыв. Его видите только вы.','An admin has hidden this review. Only you can see it.','Diese Bewertung wurde ausgeblendet. Nur Sie sehen sie.','Cet avis a été masqué. Vous seul le voyez.','Un administrador ocultó esta reseña. Solo tú la ves.','Un amministratore ha nascosto la recensione. La vedi solo tu.','Um administrador ocultou esta avaliação. Só você a vê.','أخفى المسؤول هذا التقييم. أنت وحدك تراه.','管理员已隐藏此评价，仅您可见。','管理者が非表示にしました。あなただけに表示されます。','관리자가 숨긴 리뷰예요. 나에게만 보여요.'],
 out_of:['5 üzerinden {n}','{n} из 5','{n} out of 5','{n} von 5','{n} sur 5','{n} de 5','{n} su 5','{n} de 5','{n} من 5','{n}分（满分5分）','5点中{n}点','5점 만점에 {n}점'],
 photo_failed:['Fotoğraf yüklenemedi. Başka bir fotoğraf dene.','Фото не загрузилось. Попробуйте другое.','The photo did not upload. Try another one.','Das Foto wurde nicht hochgeladen. Versuchen Sie ein anderes.','La photo n’a pas été envoyée. Essayez-en une autre.','La foto no se subió. Prueba con otra.','Foto non caricata. Provane un’altra.','A foto não foi carregada. Tente outra.','تعذّر رفع الصورة. جرّب صورة أخرى.','照片上传失败，请换一张。','写真をアップロードできませんでした。別の写真をお試しください。','사진을 올리지 못했어요. 다른 사진을 골라 주세요.'],
} satisfies Record<string,Row>;
export function rw(key:keyof typeof reviewWords,lang:Lang,values:Record<string,string|number>={}){
 return reviewWords[key][Math.max(0,order.indexOf(lang))].replace(/\{(\w+)\}/g,(all,k)=>k in values?String(values[k]):all);
}
