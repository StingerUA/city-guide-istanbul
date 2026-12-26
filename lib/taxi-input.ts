import {z} from 'zod';
/** What an admin may save as the taxi tariff. No server modules here, so tests can use it directly. */
const money=z.number().min(1).max(100000),day=z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);
const rate=z.object({open:money,km:money,hour:money,min:money});
/** Films open on YouTube only, so nobody can point visitors to another site through this field. */
const video=z.string().trim().max(200).regex(/^(https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[\w-]{6,20}([?&][\w=&-]*)?)?$/);
export const tariffInput=z.object({from:day,rates:z.object({yellow:rate,turquoise:rate,black:rate}),
 tolls:z.object({bridge:money,yss:money,tunnel:money,tunnelNight:money,until:day}),video,version:z.number().int().min(0)});
