import { after } from 'next/server';
import { advance, browserSetup, getCall, hangUp, startCall, type Target } from '@/lib/server/calls';
import { db } from '@/lib/server/db';
import { mustHaveMother, recipe, saveMom } from '@/lib/server/family';
import { body, hash, Oops, route } from '@/lib/server/http';

type P = { token: string };
async function open(token: string) {
  const [link] = await db<{ user_id: string; kind: 'talk' | 'permission'; target: Target }>('select * from links where token = $1 and expires > now()', [hash(token)]);
  if (!link) throw new Oops('यह लिंक अब काम नहीं करता। घर वालों से नया लिंक माँगिए।', 404);
  return link;
}

/** What Mom's page needs. She has no account and sees nothing else. */
export const GET = route<P>(async (_, { token }) => {
  const link = await open(token);
  const { mom } = await mustHaveMother(link.user_id);
  const dish = link.kind === 'talk' ? (link.target.dish ?? (link.target.recipe ? (await recipe(link.user_id, link.target.recipe)).name : 'रेसिपी')) : null;
  return { kind: link.kind, dish, consent: mom.consent };
});

export const POST = route<P>(async (req, { token }) => {
  const [link, v] = [await open(token), await body(req)];
  const { mom } = await mustHaveMother(link.user_id);
  if (link.kind === 'permission') {
    const yes = v.consent ?? {};
    const record = yes.record === true || yes.voice === true;
    const saved = await saveMom(link.user_id, { consent: { call: yes.call === true, record, voice: yes.voice === true } });
    return { consent: saved.consent };
  }
  if (v.action === 'start') {
    // Her own tap decides about recording, every time.
    if (typeof v.record === 'boolean' && v.record !== mom.consent.record) await saveMom(link.user_id, { consent: { ...mom.consent, record: v.record, voice: v.record && mom.consent.voice } });
    const call = await startCall(link.user_id, link.target, true);
    return { call: call.id, setup: await browserSetup(call) };
  }
  if (v.action === 'end' && typeof v.call === 'string') {
    await getCall(v.call, link.user_id);
    await hangUp(v.call);
    after(() => advance(v.call));
    return;
  }
  throw new Oops('We don’t know how to do that.');
});
