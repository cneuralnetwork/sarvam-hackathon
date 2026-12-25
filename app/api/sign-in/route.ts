import { db } from '@/lib/server/db';
import { body, hash, Oops, openSession, route, spend, visitor } from '@/lib/server/http';

export const POST = route(async (req) => {
  const code = String((await body(req)).code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  await spend('code', visitor(req));
  const [row] = await db('delete from codes where code = $1 and expires > now() returning user_id', [hash(code)]);
  if (!row) throw new Oops('That code didn’t work. Get a new one in Settings on your other phone.', 401);
  await openSession(row.user_id);
});
