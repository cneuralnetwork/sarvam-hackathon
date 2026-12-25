import { db } from '@/lib/server/db';
import { hash, route, sameSite, spend, user } from '@/lib/server/http';
import { randomInt } from 'node:crypto';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** A code for signing in on another phone. Works once, for 10 minutes. */
export const POST = route(async (req) => {
  sameSite(req);
  const me = await user();
  await spend('code', me);
  const code = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  await db('delete from codes where user_id = $1', [me]);
  await db(`insert into codes (code, user_id, expires) values ($1, $2, now() + interval '10 minutes')`, [hash(code), me]);
  return { code };
});
