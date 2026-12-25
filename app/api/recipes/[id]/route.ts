import { db } from '@/lib/server/db';
import { editRecipe } from '@/lib/server/family';
import { body, Oops, route, sameSite, user } from '@/lib/server/http';
import { words } from '@/lib/server/text';

type P = { id: string };
/** The few things a person may change: how many they cook for, which questions to skip, a new question, a note. */
export const PATCH = route<P>(async (req, { id }) => {
  const [me, v] = [await user(), await body(req)];
  const next = await editRecipe(me, decodeURIComponent(id), (r) => {
    const out = { ...r };
    if (Number.isInteger(v.cookFor) && v.cookFor >= 1 && v.cookFor <= 100) out.cookFor = v.cookFor;
    if (typeof v.note === 'string') out.note = v.note.trim().slice(0, 1000) || undefined;
    if (v.dismissed && typeof v.dismissed === 'object') out.facts = out.facts.map((f) => (typeof v.dismissed[f.id] === 'boolean' && f.status !== 'confirmed' ? { ...f, dismissed: v.dismissed[f.id] } : f));
    const q = v.ask;
    if (q && typeof q.question === 'string' && q.question.trim() && /^q-\d{1,3}$/.test(q.id) && !out.facts.some((f) => f.id === q.id)) {
      if (out.facts.length >= 80) throw new Oops('This recipe has too many questions already.');
      const question = q.question.trim().slice(0, 200);
      out.facts = [...out.facts, { id: q.id, name: question.slice(0, 60), group: 'method', status: 'missing', question, why: 'You asked this while cooking.', keywords: words(question).filter((w) => w.length > 3).slice(0, 8) }];
    }
    return out;
  });
  if (!next) throw new Oops('That recipe isn’t here any more.', 404);
  return { recipe: next };
});

export const DELETE = route<P>(async (req, { id }) => {
  sameSite(req);
  const [me, recipe] = [await user(), decodeURIComponent(id)];
  const [row] = await db('delete from recipes where user_id = $1 and id = $2 returning data', [me, recipe]);
  const clips = [...(row?.data.facts ?? []), row?.data.tip].map((x: any) => x?.source?.clip).filter(Boolean);
  if (clips.length) await db('delete from clips where user_id = $1 and id = any($2)', [me, clips]);
});
