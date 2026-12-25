/* Checks that words the model reports were really said or written. */
const clean = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}/.½¼¾]+/gu, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
export const words = (s: string) => clean(s).split(' ').filter(Boolean);

/** True only if the quote appears word for word in one of the passages. */
export function saidIn(quote: unknown, passages: string[]) {
  if (typeof quote !== 'string') return false;
  const q = clean(quote);
  return q.length > 0 && passages.some((p) => ` ${clean(p)} `.includes(` ${q} `));
}

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const alike = (a: string, b: string) => a === b || 1 - distance(a, b) / Math.max(a.length, b.length) >= 0.7;

/** Finds when a quote was said. Two transcripts of one call differ a little, so close is good enough. */
export function locate(quote: string, heard: { text: string; start: number; end: number }[]): { start: number; end: number } | null {
  const q = words(quote);
  const h = heard.flatMap((w) => words(w.text).map((t) => ({ t, start: w.start, end: w.end })));
  if (!q.length || !h.length) return null;
  let best = { score: 0, from: 0, to: 0 };
  for (let from = 0; from < h.length; from++) {
    let at = from;
    let hits = 0;
    let last = from;
    for (const w of q) {
      for (let k = at; k < Math.min(h.length, at + 3); k++) {
        if (!alike(w, h[k].t)) continue;
        hits++;
        last = k;
        at = k + 1;
        break;
      }
    }
    const score = hits / Math.max(q.length, last - from + 1);
    if (score > best.score) best = { score, from, to: last };
  }
  // One or two words must match fully, or "haan" would match anything.
  if (best.score < (q.length <= 2 ? 0.99 : 0.65)) return null;
  return { start: h[best.from].start, end: h[best.to].end };
}
