import { readTarget } from '@/lib/server/calls';
import { db } from '@/lib/server/db';
import { mustHaveMother } from '@/lib/server/family';
import { body, hash, route, spend, token, user } from '@/lib/server/http';

/** A private link for Mom's own phone. Only a hash of it is stored. */
export const POST = route(async (req) => {
  const [me, v] = [await user(), await body(req)];
  await mustHaveMother(me);
  await spend('link', me);
  const permission = v.kind === 'permission';
  const target = permission ? {} : readTarget(v);
  const t = token();
  await db('insert into links (token, user_id, kind, target, expires) values ($1, $2, $3, $4, $5)', [hash(t), me, permission ? 'permission' : 'talk', JSON.stringify(target), new Date(Date.now() + (permission ? 30 : 7) * 86_400_000)]);
  return { path: `/m/${t}` };
});
