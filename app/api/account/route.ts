import { db } from '@/lib/server/db';
import { deleteHerVoice } from '@/lib/server/family';
import { closeSession, Oops, route, sameSite, whoami } from '@/lib/server/http';

export const DELETE = route(async (req) => {
  sameSite(req);
  const me = await whoami();
  if (me) {
    // Her copied voice lives at Sarvam. Lose its ID and nobody could ever delete it, so that goes first.
    if (!(await deleteHerVoice(me))) throw new Oops('Her recordings are deleted, but Sarvam hasn’t deleted her copied voice yet. Try again in a minute.', 502);
    await db('delete from users where id = $1', [me]);
  }
  await closeSession();
});
