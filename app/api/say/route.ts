import { route, user } from '@/lib/server/http';
import { explain } from '@/lib/server/sarvam';
import { sound } from '@/lib/server/sound';
import { say } from '@/lib/server/voice';

/** Reads out a step or an answer: in Mom's copied voice if she agreed, otherwise in the app's. */
export const GET = route(async (req) => {
  const q = new URL(req.url).searchParams;
  const { audio, mime } = await say(await user(), { recipe: q.get('recipe') ?? undefined, step: Number(q.get('step')) || undefined, fact: q.get('fact') ?? undefined, hello: q.has('hello') }).catch((e) => { throw explain(e); });
  return sound(req, audio, mime);
});
