import {list,insert,DataError} from './supabase/data';
import type {AppNotification,NotificationKind,NotifyPrefs,Profile} from './model';

/**
 * Notifications live in cg_notifications: a row per person (user_id) for things that happened to
 * them (booking confirmed, support reply, review answered, partner decision) and rows without
 * user_id for announcements an admin sends to everyone. "Unread" is everything newer than the
 * person's notificationsSeenAt, so opening the bell marks all of them read in one write.
 */
export const defaultPrefs:NotifyPrefs={booking:true,support:true,review:true,news:true};
export function prefsOf(saved?:Partial<NotifyPrefs>):NotifyPrefs{return {...defaultPrefs,...(saved||{})}}

type Payload=Omit<AppNotification,'id'|'kind'|'createdAt'>;
type Row={id:string;user_id:string|null;kind:NotificationKind;payload:Payload;created_at:string};
const toNotification=(r:Row):AppNotification=>({...r.payload,id:r.id,kind:r.kind,createdAt:r.created_at});
const missingTable=(e:unknown)=>e instanceof DataError&&e.code==='missing_table';

/** Best effort: a notification never blocks or fails the action that caused it. */
export async function notify(userId:string,kind:Exclude<NotificationKind,'news'>,payload:Payload){
 try{
  // Partner decisions always arrive; the other kinds follow the person's settings.
  if(kind!=='partner'){
   const rows=await list<{payload:Profile}>('cg_users',{id:'eq.'+userId},'payload');
   if(rows.length&&!prefsOf(rows[0].payload?.notifyPrefs)[kind])return;
  }
  await insert('cg_notifications',[{id:crypto.randomUUID(),user_id:userId,kind,payload,created_at:new Date().toISOString()}]);
 }catch(e){console.error(JSON.stringify({event:'notification_failed',kind,reason:missingTable(e)?'missing_table':'error'}))}
}

/** The person's latest notifications and announcements (announcements only if they keep them on). */
export async function notificationsFor(u:Profile):Promise<AppNotification[]>{
 try{
  const rows=await list<Row>('cg_notifications',{or:'(user_id.eq.'+u.id+',user_id.is.null)',order:'created_at.desc',limit:'40'});
  const news=prefsOf(u.notifyPrefs).news;
  return rows.filter(r=>r.user_id===u.id||(r.user_id===null&&news))
   .sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(toNotification);
 }catch(e){if(missingTable(e))return [];throw e}
}

/** Announcements for the admin page. */
export async function announcementList():Promise<AppNotification[]>{
 try{
  const rows=await list<Row>('cg_notifications',{user_id:'is.null',order:'created_at.desc',limit:'50'});
  return rows.filter(r=>r.user_id===null).sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(toNotification);
 }catch(e){if(missingTable(e))return [];throw e}
}
