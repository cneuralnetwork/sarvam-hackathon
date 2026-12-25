import type { Fact, Mom, Recipe, Source } from './types';
import { answerFor } from './sample';

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

export function formatQty(n: number) {
  const q = Math.max(0.25, Math.round(n * 4) / 4);
  const whole = Math.floor(q);
  return `${whole || ''}${FRACTIONS[String(q - whole)] ?? ''}`;
}

/** The value to show, scaled from the servings she had in mind. */
export function valueOf(f: Fact, scale = 1) {
  if (f.qty !== undefined) return `${formatQty(f.qty * scale)} ${f.unit ?? ''}`.trim();
  return f.text ?? '';
}

/** Can we play her saying it? */
export const canPlay = (mom: Mom | null, s?: Source) => !!mom?.consent.record && s?.kind === 'call' && !s.deleted && !s.silent;

export const toAsk = (r: Recipe) => r.facts.filter((f) => f.status !== 'confirmed' && !f.dismissed).slice(0, 6);
export const known = (r: Recipe) => r.facts.filter((f) => f.status === 'confirmed').length;
export const scaleOf = (r: Recipe) => (r.cookFor ?? r.servings) / r.servings;
export const things = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`;

/** Writes Mom's answers into the recipe. */
export function applyAnswers(r: Recipe, factIds: string[], label = 'Today'): Recipe {
  return {
    ...r,
    facts: r.facts.map((f, i) => {
      if (!factIds.includes(f.id)) return f;
      const a = answerFor(f);
      const source = { kind: 'call' as const, label: `${label}, 0:${String(18 + ((i * 17) % 40)).padStart(2, '0')}` };
      if (!f.sample) return { ...f, status: 'vague', text: '“andaaz se”', quote: a.quote, source, dismissed: true };
      return { ...f, status: 'confirmed', qty: a.qty, unit: a.unit, text: a.text, quote: a.quote, source };
    }),
  };
}

/** Finds the fact a spoken question is about. */
export function findFact(r: Recipe, said: string) {
  const words = said.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/);
  let best: Fact | undefined;
  let score = 0;
  for (const f of r.facts) {
    const s = f.keywords.filter((k) => words.includes(k)).length + (f.question.toLowerCase() === said.trim().toLowerCase() ? 5 : 0);
    if (s > score) [best, score] = [f, s];
  }
  return best;
}

export const slug = (name: string, taken: string[]) => {
  const base = name.toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'recipe';
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
};
