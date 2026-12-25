/* Mom, her recipes, and everything kept about her voice. */
import { newMom } from '../sample';
import { isLanguage } from '../languages';
import { HOURS } from '../hours';
import type { Mom, Recipe, Source } from '../types';
import { db, tx, type Db } from './db';
import { Oops } from './http';
import { removeVoice } from './sarvam';

export async function mother(userId: string, q: Db = db): Promise<{ mom: Mom; voiceId: string | null; hasSample: boolean } | null> {
  const [row] = await q('select data, voice_id, sample is not null as has_sample from moms where user_id = $1', [userId]);
  return row ? { mom: row.data, voiceId: row.voice_id, hasSample: row.has_sample } : null;
}
export async function mustHaveMother(userId: string) {
  const m = await mother(userId);
  if (!m) throw new Oops('Add Mummy first.', 409);
  return m;
}
export const recipes = async (userId: string): Promise<Recipe[]> => (await db('select data from recipes where user_id = $1 order by created desc', [userId])).map((r) => r.data);
export async function recipe(userId: string, id: string): Promise<Recipe> {
  const [row] = await db('select data from recipes where user_id = $1 and id = $2', [userId, id]);
  if (!row) throw new Oops('That recipe isn’t here any more.', 404);
  return row.data;
}
/** Changes one recipe while nothing else can. */
export const editRecipe = (userId: string, id: string, fn: (r: Recipe, q: Db) => Recipe | Promise<Recipe>) =>
  tx(async (q) => {
    const [row] = await q('select data from recipes where user_id = $1 and id = $2 for update', [userId, id]);
    if (!row) return null;
    const next = await fn(row.data, q);
    await q('update recipes set data = $3 where user_id = $1 and id = $2', [userId, id, JSON.stringify(next)]);
    return next;
  });
export async function addRecipe(q: Db, userId: string, r: Omit<Recipe, 'id'>): Promise<string> {
  const base = r.name.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) || 'recipe';
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    const [row] = await q('insert into recipes (user_id, id, data) values ($1, $2, $3) on conflict do nothing returning id', [userId, id, JSON.stringify({ ...r, id })]);
    if (row) return id;
  }
}

/** Reads only fields a person may change, and only values that make sense. */
export function momPatch(v: Record<string, any>): Partial<Mom> {
  const out: Partial<Mom> = {};
  if (typeof v.name === 'string' && v.name.trim()) out.name = v.name.trim().slice(0, 40);
  if (typeof v.phone === 'string') {
    if (!/^\d{10}$/.test(v.phone)) throw new Oops('Add all 10 digits of her number.');
    out.phone = v.phone;
  }
  if (isLanguage(v.language)) out.language = v.language;
  if (HOURS.includes(v.hours)) out.hours = v.hours;
  if (v.voice === 'none' || v.voice === 'ready') out.voice = v.voice;
  if (v.consent && typeof v.consent === 'object') out.consent = { call: v.consent.call === true, record: v.consent.record === true, voice: v.consent.voice === true && v.consent.record === true };
  return out;
}
export async function saveMom(userId: string, patch: Partial<Mom>): Promise<Mom> {
  const mom = await tx(async (q) => {
    const [row] = await q('select data, voice_id from moms where user_id = $1 for update', [userId]);
    const old: Mom = row?.data ?? newMom;
    const next: Mom = { ...old, ...patch };
    // Her copied voice is used only while she agrees, and only once it exists.
    if (!next.consent.voice || !row?.voice_id) next.voice = 'none';
    await q('insert into moms (user_id, data) values ($1, $2) on conflict (user_id) do update set data = excluded.data', [userId, JSON.stringify(next)]);
    return next;
  });
  if (!mom.consent.voice) await forgetCopies(userId);
  return mom;
}

/** Deletes her copied voice at Sarvam. If Sarvam can't be reached the ID is kept, and the server keeps trying. */
export async function forgetCopies(userId?: string): Promise<boolean> {
  const rows = await db(`select user_id, voice_id from moms where voice_id is not null and voice_id not like 'creating:%' and (data->'consent'->>'voice') = 'false' ${userId ? 'and user_id = $1' : ''}`, userId ? [userId] : []);
  let all = true;
  for (const r of rows) {
    try {
      await removeVoice(r.voice_id);
      await db('update moms set voice_id = null where user_id = $1 and voice_id = $2', [r.user_id, r.voice_id]);
      await db('delete from speech where user_id = $1', [r.user_id]);
    } catch (e) {
      console.error('Her copied voice is not deleted yet, will try again:', (e as Error).message);
      all = false;
    }
  }
  return all;
}

/** Deletes every recording and the copy. Her words stay, as text. */
export async function deleteHerVoice(userId: string): Promise<boolean> {
  const gone = (s: Source): Source => {
    const { clip, ...rest } = s;
    return s.kind === 'call' ? { ...rest, deleted: true } : s;
  };
  await tx(async (q) => {
    await q(`update moms set sample = null, data = jsonb_set(jsonb_set(data, '{voice}', '"none"'), '{consent,voice}', 'false') where user_id = $1`, [userId]);
    await q('delete from clips where user_id = $1', [userId]);
    await q('delete from speech where user_id = $1', [userId]);
    await q(`update calls set clips = 'none' where user_id = $1`, [userId]);
    for (const row of await q('select id, data from recipes where user_id = $1 for update', [userId])) {
      const r: Recipe = row.data;
      const next: Recipe = { ...r, facts: r.facts.map((f) => (f.source ? { ...f, source: gone(f.source) } : f)), ...(r.tip ? { tip: { ...r.tip, source: gone(r.tip.source) } } : {}) };
      await q('update recipes set data = $3 where user_id = $1 and id = $2', [userId, row.id, JSON.stringify(next)]);
    }
  });
  return forgetCopies(userId);
}
