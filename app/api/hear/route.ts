import { understand } from '@/lib/server/engine';
import { recipe } from '@/lib/server/family';
import { body, Oops, route, sameSite, spend, user } from '@/lib/server/http';
import { explain, transcribe } from '@/lib/server/sarvam';

/** A few seconds of kitchen sound, or a typed question. Audio is read once and not kept. */
export const POST = route(async (req) => {
  sameSite(req);
  const me = await user();
  const q = new URL(req.url).searchParams;
  const r = await recipe(me, q.get('recipe') ?? '');
  await spend('hear', me);
  try {
    let said: string;
    if (req.headers.get('content-type')?.startsWith('audio/')) {
      const wav = new Uint8Array(await req.arrayBuffer());
      // 12 seconds at 16 kHz is about 400 KB.
      if (wav.length > 600_000) throw new Oops('That was too long.', 413);
      said = (await transcribe(wav, { keyterms: [r.name, ...r.facts.map((f) => f.name)] })).text.trim();
    } else said = String((await body(req)).text ?? '').trim();
    said = said.slice(0, 300);
    if (!said) return { said, intent: 'ignore', fact: null };
    return { said, ...(await understand(said, r, r.steps[Number(q.get('step')) - 1]?.text ?? '')) };
  } catch (e) {
    throw explain(e);
  }
});
