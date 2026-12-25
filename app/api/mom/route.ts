import { db } from '@/lib/server/db';
import { live } from '@/lib/server/env';
import { momPatch, saveMom } from '@/lib/server/family';
import { body, Oops, openSession, route, spend, token, visitor, whoami } from '@/lib/server/http';

/** Saves Mom's details. The first save opens an account, so nobody needs a password to start. */
export const PUT = route(async (req) => {
  const patch = momPatch(await body(req));
  if (!live()) throw new Oops('The server has no Sarvam key.', 503);
  let id = await whoami();
  if (!id) {
    if (!patch.name || !patch.phone) throw new Oops('Add her name and number first.');
    await spend('account', visitor(req));
    id = token();
    await db('insert into users (id) values ($1)', [id]);
    await openSession(id);
  }
  return { mom: await saveMom(id, patch) };
});
