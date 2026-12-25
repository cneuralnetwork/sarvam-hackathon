/* Notebook photos. They go to Sarvam to be read and are never stored here. */
import { languageOf } from '../languages';
import { db, tx } from './db';
import { readPage, readRecipe, type Unclear } from './engine';
import { addRecipe } from './family';
import { Oops, spend, token } from './http';
import { explain, parseStatus, parseText, startParse } from './sarvam';

type Data = { pages: number; done?: number; blurry?: number; name?: string; text?: string; unclear?: Unclear[]; recipe?: string };
type Row = { id: string; user_id: string; status: 'reading' | 'check' | 'saving' | 'saved' | 'blurry' | 'failed'; job_id: string; language: string; data: Data; error: string | null; tries: number; created: Date };

const MAX = 5;
export async function startScan(userId: string, files: File[], language: string): Promise<Row> {
  if (!files.length || files.length > MAX) throw new Oops(`Send 1 to ${MAX} photos.`);
  for (const f of files) {
    const head = Buffer.from(await f.slice(0, 4).arrayBuffer()).toString('hex');
    const type = head.startsWith('ffd8ff') ? 'image/jpeg' : head === '89504e47' ? 'image/png' : null;
    if (!type || type !== f.type) throw new Oops('Use a photo saved as JPEG or PNG.');
    if (f.size > 8_000_000) throw new Oops('That photo is too big. Try a smaller one.', 413);
  }
  await spend('scan', userId);
  const id = token();
  const job = await startParse(files, languageOf(language).code, id).catch((e) => { throw explain(e); });
  return (await db<Row>('insert into scans (id, user_id, status, job_id, language, data) values ($1, $2, $3, $4, $5, $6) returning *', [id, userId, 'reading', job, language, JSON.stringify({ pages: files.length })]))[0];
}

/** Checks on the reading, and moves it along once Sarvam has finished. */
export async function lookAtScan(userId: string, id: string): Promise<Row> {
  const [row] = await db<Row>(`update scans set lease = now() + interval '4 minutes' where id = $1 and user_id = $2 and status = 'reading' and (lease is null or lease < now()) returning *`, [id, userId]);
  if (row) {
    const set = (status: Row['status'], data: Data, error: string | null = null) => db('update scans set status = $2, data = $3, error = $4, lease = null where id = $1', [id, status, JSON.stringify(data), error]);
    try {
      const s = await parseStatus(row.job_id);
      if (['completed', 'partially_completed'].includes(s.status)) {
        const pages = await parseText(row.job_id, row.data.pages);
        const empty = pages.findIndex((p) => p.replace(/[^\p{L}\p{N}]/gu, '').length < 8);
        if (empty >= 0) await set('blurry', { ...row.data, blurry: empty + 1 });
        else {
          const text = pages.join('\n\n');
          await set('check', { ...row.data, text, ...(await readPage(text, languageOf(row.language).name)) });
        }
      } else if (['failed', 'rejected'].includes(s.status)) {
        const bad = s.documents?.findIndex((d) => d.error?.code === 'DOCUMENT_UNREADABLE') ?? -1;
        await (bad >= 0 ? set('blurry', { ...row.data, blurry: bad + 1 }) : set('failed', row.data, 'We couldn’t read these pages. Try new photos.'));
      } else if (Date.now() - +new Date(row.created) > 600_000) await set('failed', row.data, 'Reading took too long. Try again.');
      else await set('reading', { ...row.data, done: s.usage?.pages_processed ?? 0 });
    } catch (e) {
      const why = explain(e).message;
      if (row.tries >= 2) await set('failed', row.data, why);
      else await db('update scans set lease = null, tries = tries + 1 where id = $1', [id]);
    }
  }
  const [now] = await db<Row>('select * from scans where id = $1 and user_id = $2', [id, userId]);
  if (!now) throw new Oops('That scan isn’t here any more.', 404);
  return now;
}

/** The page as plain text and tappable unclear words, in reading order. */
function parts(text: string, unclear: Unclear[]): (string | Unclear)[] {
  let out: (string | Unclear)[] = [text];
  for (const u of unclear)
    out = out.flatMap((p, i, all) => {
      if (typeof p !== 'string' || all.slice(0, i).some((x) => x === u)) return [p];
      const at = all.findIndex((x) => typeof x === 'string' && x.includes(u.word));
      if (at !== i) return [p];
      const cut = p.indexOf(u.word);
      return [p.slice(0, cut), u, p.slice(cut + u.word.length)].filter((x) => x !== '');
    });
  return out;
}
export const viewScan = (s: Row) => ({ id: s.id, status: s.status, error: s.error, pages: s.data.pages, done: s.data.done ?? 0, blurry: s.data.blurry, name: s.data.name, recipe: s.data.recipe, parts: s.data.text ? parts(s.data.text, s.data.unclear ?? []) : [] });

/** The person has checked the page. Their corrections go in, and what is still unclear becomes a question for Mom. */
export async function saveScan(userId: string, id: string, fixed: Record<string, unknown>): Promise<string> {
  const [row] = await db<Row>(`update scans set status = 'saving', lease = now() + interval '6 minutes' where id = $1 and user_id = $2 and (status = 'check' or (status = 'saving' and lease < now())) returning *`, [id, userId]);
  if (!row) {
    const [old] = await db<Row>('select * from scans where id = $1 and user_id = $2', [id, userId]);
    if (old?.data.recipe) return old.data.recipe;
    throw new Oops(old?.status === 'saving' ? 'We’re still writing it down. One moment.' : 'Scan the page again.', 409);
  }
  try {
    const unclear = row.data.unclear ?? [];
    const right = (u: Unclear) => (typeof fixed[u.id] === 'string' ? (fixed[u.id] as string).trim().slice(0, 60) : '');
    const text = parts(row.data.text ?? '', unclear).map((p) => (typeof p === 'string' ? p : right(p) || p.word)).join('');
    const label = `Notebook, ${row.data.pages === 1 ? 'page 1' : `pages 1 to ${row.data.pages}`}`;
    const { recipe } = await readRecipe(text, [text], { dish: row.data.name ?? '', language: languageOf(row.language).name, source: { kind: 'page', label } }, unclear.filter((u) => !right(u)).map((u) => u.word));
    if (!recipe.steps.length && !recipe.facts.some((f) => f.status !== 'missing')) throw new Oops('We couldn’t find a recipe on this page.', 422);
    return await tx(async (q) => {
      const made = await addRecipe(q, userId, { ...recipe, name: row.data.name || recipe.name });
      // The page text has done its job.
      await q(`update scans set status = 'saved', lease = null, data = $2 where id = $1`, [id, JSON.stringify({ pages: row.data.pages, recipe: made } satisfies Data)]);
      return made;
    });
  } catch (e) {
    await db(`update scans set status = 'check', lease = null where id = $1`, [id]);
    throw explain(e);
  }
}
