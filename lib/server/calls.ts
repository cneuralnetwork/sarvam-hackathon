/* A call, from ringing to a finished recipe. Every step can safely run twice: webhooks repeat, and people reload. */
import { languageOf } from '../languages';
import { inHours, nextSlot } from '../hours';
import { toAsk } from '../recipe';
import type { CallMode, Line, Mom, Recipe } from '../types';
import { db, tx } from './db';
import { herWords, keyOf, readAnswers, readRecipe, script, writeAnswers, writeUnits, type Asked } from './engine';
import { env, live } from './env';
import { addRecipe, editRecipe, mother, mustHaveMother, recipe, recipes } from './family';
import { Oops, sign, spend, token } from './http';
import { explain, findAttempt, findTalk, recording, ring, SarvamError, transcribe, transcript, translate, type Attempt } from './sarvam';
import { locate, words } from './text';
import { cut, pieces, readWav, speech, voiceSample, writeWav } from './wav';

export type Target = { mode: CallMode; dish?: string; recipe?: string; fact?: string };
type Row = {
  id: string; user_id: string; mode: CallMode; route: 'phone' | 'browser'; title: string; recipe_id: string | null;
  asked: Asked[]; answers: { key: string; quote: string }[]; status: string; clips: string; attempt_id: string | null; interaction_id: string | null;
  result: Result | null; error: string | null; tries: number; checked: Date | null; created: Date; ended: Date | null;
};
export type Result = { recipe: string | null; name: string; got: string[]; total: number; left: number };

export const readTarget = (v: Record<string, any>): Target => {
  if (!['capture', 'fill', 'live'].includes(v.mode)) throw new Oops('What should we ask her?');
  const s = (x: unknown, n: number) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, n) : undefined);
  return { mode: v.mode, dish: s(v.dish, 60), recipe: s(v.recipe, 80), fact: s(v.fact, 80) };
};

async function plan(userId: string, t: Target): Promise<{ title: string; asked: Asked[] }> {
  if (t.mode === 'capture') {
    if (!t.dish) throw new Oops('Which dish should we ask about?');
    return { title: t.dish, asked: [] };
  }
  const all = t.recipe ? [await recipe(userId, t.recipe)] : await recipes(userId);
  const asked = all.flatMap((r) => (t.fact ? r.facts.filter((f) => f.id === t.fact) : toAsk(r)).map((fact) => ({ recipe: r.id, name: r.name, fact }))).slice(0, 6);
  if (!asked.length) throw new Oops('There is nothing to ask her.');
  return { title: all.length === 1 ? all[0].name : 'Your recipes', asked };
}

/** The first thing Mom hears. It always says this is an AI, and asks before recording. */
async function opening(mom: Mom, mode: CallMode, title: string, n: number) {
  const { code } = languageOf(mom.language);
  const rec = mom.consent.record;
  if (code === 'hi-IN') {
    const why = mode === 'capture' ? `मुझे ${title} की रेसिपी पूछनी थी।` : mode === 'live' ? 'अभी खाना बन रहा है, बस एक सवाल है।' : `आपकी रेसिपी के बारे में बस ${n === 1 ? 'एक सवाल है' : `${n} सवाल हैं`}।`;
    return `नमस्ते आंटी, मैं अंदाज़ से का एआई हूँ। ${why} ${rec ? 'क्या मैं यह कॉल रिकॉर्ड कर सकता हूँ?' : 'क्या अभी बात कर सकते हैं?'}`;
  }
  const why = mode === 'capture' ? `I wanted to ask you how you make ${title}.` : mode === 'live' ? 'Your family is cooking right now, and I have just one question.' : `I have ${n === 1 ? 'just one question' : `just ${n} questions`} about your recipes.`;
  const english = `Hello aunty, I am an AI from Andaaz Se. ${why} ${rec ? 'May I record this call?' : 'Can we talk now?'}`;
  if (code === 'en-IN') return english;
  return translate(english, code).catch(() => english);
}

const variables = (id: string, mom: Mom, t: { mode: CallMode; title: string; asked: Asked[] }): Record<string, string> => ({
  call_id: id,
  purpose: { capture: 'capture', fill: 'fill_gaps', live: 'live_question' }[t.mode],
  dish: t.title,
  mom_name: mom.name,
  questions: t.asked.map((a) => `[${keyOf(a)}] ${a.name}: ${a.fact.question}`).join('\n') || 'none',
  known_units: mom.units.filter((u) => u.value).map((u) => `${u.name} = ${u.value}`).join(', ') || 'none',
  may_record: mom.consent.record ? 'ask' : 'no',
});

export async function startCall(userId: string, t: Target, viaLink = false): Promise<Row> {
  const can = live()?.calls ?? 'none';
  if (can === 'none') throw new Oops('Calls aren’t set up yet.', 503);
  const { mom } = await mustHaveMother(userId);
  if (!viaLink && !mom.consent.call) throw new Oops(`Ask ${mom.name} if we may call her first.`, 403);
  const p = await plan(userId, t);
  const route = viaLink || can === 'browser' ? 'browser' : 'phone';
  if (route === 'phone') {
    const [busy] = await db<Row>(`select * from calls where user_id = $1 and route = 'phone' and status in ('ringing', 'live') and ended is null and created > now() - interval '15 minutes' order by created desc limit 1`, [userId]);
    if (busy) {
      if (busy.mode === t.mode && busy.title === p.title) return busy;
      throw new Oops(`We’re already on a call with ${mom.name}.`, 409);
    }
    if (!inHours(mom.hours)) throw new Oops(`${mom.name} picked ${mom.hours} for calls.`, 409);
    if (!env.mayRing(mom.phone)) throw new Oops('This number isn’t on the list this app may call. Add it to CALL_PHONES.', 403);
  }
  await spend('call', userId);
  const id = token();
  const [row] = await db<Row>('insert into calls (id, user_id, mode, route, title, recipe_id, asked) values ($1, $2, $3, $4, $5, $6, $7) returning *', [id, userId, t.mode, route, p.title, t.recipe ?? null, JSON.stringify(p.asked)]);
  await db('delete from callbacks where user_id = $1 and title = $2', [userId, p.title]);
  if (route === 'browser') return row;

  try {
    const url = env.appUrl();
    const hook = url?.startsWith('https:') && env.agentSecret() ? { url: `${url}/api/agent/result`, metadata: { call_id: id, check: sign(id) } } : undefined;
    const attempt = await ring(`+91${mom.phone}`, variables(id, mom, { ...t, ...p }), await opening(mom, t.mode, p.title, p.asked.length), languageOf(mom.language).name, hook);
    return (await db<Row>('update calls set attempt_id = $2 where id = $1 returning *', [id, attempt]))[0];
  } catch (e) {
    const lost = e instanceof SarvamError && e.status === 0;
    const why = lost ? `We lost the connection while ringing. Her phone may still ring, so check with ${mom.name} before trying again.` : explain(e).message;
    await db(`update calls set status = 'failed', error = $2 where id = $1`, [id, why]);
    throw new Oops(why, 502);
  }
}

/** What the browser needs to open its own line to the agent. No key in here. */
export async function browserSetup(call: Row) {
  const a = env.agent()!;
  const { mom } = await mustHaveMother(call.user_id);
  const t = { mode: call.mode, title: call.title, asked: call.asked };
  return {
    org_id: a.org, workspace_id: a.workspace, app_id: a.app, ...(a.version ? { version: a.version } : {}),
    user_identifier: call.id, user_identifier_type: 'custom', input_sample_rate: 16000, output_sample_rate: 16000,
    agent_variables: variables(call.id, mom, t), initial_language_name: languageOf(mom.language).name,
    initial_bot_message: await opening(mom, call.mode, call.title, call.asked.length),
  };
}

export async function getCall(id: string, userId?: string): Promise<Row> {
  const [row] = await db<Row>('select * from calls where id = $1', [id]);
  if (!row || (userId && row.user_id !== userId)) throw new Oops('That call isn’t here.', 404);
  return row;
}
export const viewCall = (c: Row) => ({
  id: c.id, mode: c.mode, route: c.route, title: c.title, recipe: c.recipe_id, status: c.status, result: c.result, error: c.error,
  seconds: Math.round(((c.ended ? +new Date(c.ended) : Date.now()) - +new Date(c.created)) / 1000), questions: c.asked.map((a) => ({ key: keyOf(a), text: a.fact.question })),
  lines: c.answers.flatMap((a): Line[] => {
    const q = c.asked.find((x) => keyOf(x) === a.key);
    return q ? [{ who: 'ai', text: q.fact.question }, { who: 'mom', text: a.quote, fact: a.key }] : [];
  }),
});

export const setLive = (id: string) => db(`update calls set status = 'live' where id = $1 and status = 'ringing'`, [id]);
export const hangUp = (id: string) => db(`update calls set status = case when status = 'ringing' then 'cancelled' else status end, ended = coalesce(ended, now()), checked = null where id = $1 and route = 'browser' and status in ('ringing', 'live')`, [id]);
export async function saveLiveAnswer(call: Row, key: string, quote: string) {
  if (!call.asked.some((a) => keyOf(a) === key)) return false;
  await tx(async (q) => {
    const [row] = await q('select answers from calls where id = $1 for update', [call.id]);
    await q(`update calls set answers = $2 where id = $1`, [call.id, JSON.stringify([...row.answers.filter((a: { key: string }) => a.key !== key), { key, quote: quote.slice(0, 300) }])]);
  });
  return true;
}

/** Sarvam says the call is over. Ignored if we already know. */
export async function callOver(id: string, r: { status?: string; interaction_id?: string | null; final_agent_variables?: Record<string, unknown> | null }) {
  if (r.status && r.status !== 'connected') return db(`update calls set status = 'missed', ended = now() where id = $1 and status in ('ringing', 'live') and interaction_id is null`, [id]);
  if (r.interaction_id) await connected(id, { interaction_id: r.interaction_id, agent_variables: r.final_agent_variables });
}
const connected = (id: string, a: Attempt) =>
  db(`update calls set status = 'ended', interaction_id = $2, ended = coalesce(ended, now()), checked = null, clips = $3 where id = $1 and status in ('ringing', 'live')`, [
    id, a.interaction_id, /^(no|false|nahi)/i.test(String(a.agent_variables?.recording_ok ?? '')) ? 'refused' : 'pending',
  ]);

/** Moves a call forward by whatever can be done now. Called by the screen, the webhook and the server's own clock. */
export async function advance(id: string): Promise<void> {
  const [call] = await db<Row>(
    `update calls set lease = now() + interval '5 minutes' where id = $1 and (lease is null or lease < now())
     and (status in ('ringing', 'live', 'ended') or (status = 'done' and clips = 'pending'))
     and (checked is null or checked < now() - interval '6 seconds') returning *`,
    [id],
  );
  if (!call) return;
  const free = (set = '', args: unknown[] = [], soon = false) => db(`update calls set lease = null, checked = ${soon ? 'null' : 'now()'}${set} where id = $1`, [id, ...args]);
  const age = (Date.now() - +new Date(call.created)) / 60_000;
  const since = call.ended ? (Date.now() - +new Date(call.ended)) / 60_000 : 0;
  try {
    if (call.status === 'done') {
      const done = await keepRecording(call);
      return void (await free(done || since > 5 ? `, clips = '${done || 'none'}'` : ''));
    }
    if (!call.interaction_id) {
      if (call.route === 'browser' && !call.ended) return void (await free(age > 40 ? ', ended = now()' : ''));
      const a = call.route === 'phone' ? await findAttempt(call.attempt_id ?? '', +new Date(call.created)) : await findTalk(call.id, +new Date(call.created));
      if (a && a.interaction_id && a.end_datetime) await connected(id, a);
      else if (a && call.route === 'phone' && ['no_answer', 'busy', 'failed'].includes(a.connectivity_status ?? '')) await db(`update calls set status = 'missed', ended = now() where id = $1`, [id]);
      else if (call.ended ? since > 10 : age > 60) await db(`update calls set status = 'failed', error = $2 where id = $1`, [id, 'We couldn’t get this call back from Sarvam.']);
      return void (await free('', [], !!(a?.interaction_id && a.end_datetime)));
    }
    const done = await write(call);
    await free(done ? ', tries = 0' : since > 5 ? `, status = 'empty'` : '');
  } catch (e) {
    const why = explain(e).message;
    // Three tries, then we say so and offer a button.
    if (call.status === 'done') await free(call.tries >= 3 ? `, clips = 'none'` : ', tries = tries + 1');
    else await free(call.status === 'ended' && call.tries >= 2 ? `, status = 'failed', error = $2` : ', tries = tries + 1', call.status === 'ended' && call.tries >= 2 ? [why] : []);
  }
}
export const tryAgain = (id: string) => db(`update calls set status = 'ended', error = null, tries = 0, checked = null, lease = null where id = $1 and status = 'failed' and interaction_id is not null`, [id]);

const dated = (at: Date, seconds?: number) => `${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(at)}${seconds === undefined ? '' : `, ${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`}`;

/** The transcript becomes a recipe, or answers inside one. False while the transcript is not ready. */
async function write(call: Row): Promise<boolean> {
  const turns = await transcript(call.interaction_id!);
  if (!turns.length) return false;
  const { mom } = await mustHaveMother(call.user_id);
  const language = languageOf(mom.language).name;
  const source = { kind: 'call' as const, label: `Call on ${dated(new Date(call.created))}`, call: call.id };
  const hers = herWords(turns);
  const finish = async (fn: Parameters<typeof tx>[0], units: { id: string; value: string }[]) =>
    tx(async (q) => {
      // Still ours to finish? If another worker got here first, change nothing.
      const [mine] = await q(`select id from calls where id = $1 and status = 'ended' for update`, [call.id]);
      if (!mine) return;
      const result = await fn(q);
      const [m] = await q('select data from moms where user_id = $1 for update', [call.user_id]);
      if (m && units.length) await q('update moms set data = $2 where user_id = $1', [call.user_id, JSON.stringify({ ...m.data, units: writeUnits(m.data.units, units) })]);
      const keep = m?.data.consent.record && call.clips === 'pending';
      await q(`update calls set status = 'done', result = $2, clips = $3 where id = $1`, [call.id, JSON.stringify(result), keep ? 'pending' : 'none']);
    });
  const nothing = () => db(`update calls set status = 'empty', clips = 'none' where id = $1`, [call.id]).then(() => true);

  if (call.mode === 'capture') {
    if (words(hers.join(' ')).length < 8) return nothing();
    const { recipe: r, units } = await readRecipe(script(turns), hers, { dish: call.title, language, source });
    if (!r.steps.length && !r.facts.some((f) => f.status !== 'missing')) return nothing();
    const named = { ...r, name: call.title };
    await finish(async (q) => ({ recipe: await addRecipe(q, call.user_id, named), name: call.title, got: [], total: 0, left: toAsk({ ...named, id: '' }).length }) satisfies Result, units);
    return true;
  }

  const { answers, units } = hers.length ? await readAnswers(turns, call.asked, language) : { answers: [], units: [] };
  await finish(async (q) => {
    for (const id of new Set(answers.map((a) => a.key.slice(0, a.key.lastIndexOf('/'))))) {
      const [row] = await q('select data from recipes where user_id = $1 and id = $2 for update', [call.user_id, id]);
      if (row) await q('update recipes set data = $3 where user_id = $1 and id = $2', [call.user_id, id, JSON.stringify(writeAnswers(row.data, answers, source))]);
    }
    return { recipe: call.recipe_id, name: call.title, got: answers.map((a) => a.key), total: call.asked.length, left: call.asked.length - answers.length } satisfies Result;
  }, units);
  return true;
}

/** Cuts out the moments she said each thing. Keeps those and a short voice sample, never the whole call. */
async function keepRecording(call: Row): Promise<'done' | 'none' | ''> {
  if (!(await mother(call.user_id))?.mom.consent.record) return 'none';
  const wav = await recording(call.interaction_id!);
  if (!wav) return '';
  const mom = readWav(wav);
  const spans = speech(mom);
  const { mom: m } = await mustHaveMother(call.user_id);
  const language = languageOf(m.language).code;
  const parts = pieces(spans);
  const heard: { text: string; start: number; end: number }[][] = [];
  const work = [...parts.keys()];
  await Promise.all([1, 2, 3].map(async () => {
    for (let i = work.shift(); i !== undefined; i = work.shift()) {
      const p = parts[i];
      const { words: w } = await transcribe(writeWav(cut(mom, p.start - 0.1, p.end + 0.2)), { language, words: true });
      heard[i] = w.flatMap((x) => (x.start === null || x.end === null ? [] : [{ text: x.text, start: x.start + Math.max(0, p.start - 0.1), end: x.end + Math.max(0, p.start - 0.1) }]));
    }
  }));
  const all = heard.flat();
  const clipOf = (quote: string) => {
    const at = locate(quote, all);
    return at && { at: at.start, id: token(), audio: writeWav(cut(mom, at.start - 0.25, at.end + 0.4)) };
  };
  const made = new Map<string, ReturnType<typeof clipOf>>();
  const attach = <T extends { quote?: string; source?: Recipe['facts'][number]['source'] }>(x: T): T => {
    if (x.source?.call !== call.id || !x.quote || x.source.deleted) return x;
    if (!made.has(x.quote)) made.set(x.quote, clipOf(x.quote));
    const c = made.get(x.quote);
    if (!c) return x;
    const { silent, ...source } = x.source;
    return { ...x, source: { ...source, clip: c.id, label: dated(new Date(call.created), c.at) } };
  };
  const sample = voiceSample(mom, spans);
  const ids = call.mode === 'capture' ? [call.result?.recipe] : [...new Set(call.asked.map((a) => a.recipe))];
  await tx(async (q) => {
    // She may have changed her mind while we were listening.
    const [now] = await q('select data, sample from moms where user_id = $1 for update', [call.user_id]);
    const [c] = await q('select clips from calls where id = $1', [call.id]);
    if (!now?.data.consent.record || c?.clips !== 'pending') return;
    for (const id of ids) {
      const [row] = await q('select data from recipes where user_id = $1 and id = $2 for update', [call.user_id, id]);
      if (!row) continue;
      const r: Recipe = row.data;
      await q('update recipes set data = $3 where user_id = $1 and id = $2', [call.user_id, id, JSON.stringify({ ...r, facts: r.facts.map(attach), ...(r.tip ? { tip: attach(r.tip) } : {}) })]);
    }
    for (const x of made.values()) if (x) await q('insert into clips (id, user_id, call_id, audio) values ($1, $2, $3, $4)', [x.id, call.user_id, call.id, x.audio]);
    const old = now.sample ? readWav(Buffer.from(now.sample)).rate : 0;
    if (sample && sample.rate > old) await q('update moms set sample = $2 where user_id = $1', [call.user_id, writeWav(sample)]);
  });
  return 'done';
}

/* ---------- the server's own clock ---------- */

export async function callLater(userId: string, t: Target) {
  const { mom } = await mustHaveMother(userId);
  const { title } = await plan(userId, t);
  const { at, label } = nextSlot(mom.hours);
  await db('insert into callbacks (user_id, title, target, due) values ($1, $2, $3, $4) on conflict (user_id, title) do update set target = excluded.target, due = excluded.due', [userId, title, JSON.stringify(t), new Date(at)]);
  return { recipe: title, when: label };
}
export async function callbacks(userId: string) {
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  return (await db('select title, due from callbacks where user_id = $1 order by due', [userId])).map((c) => {
    const due = new Date(c.due);
    const hour = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: true }).format(due).toLowerCase().replace(/\s/, ' ');
    return { recipe: c.title, when: `${day(due) === day(new Date()) ? 'Today' : 'Tomorrow'} at ${hour}` };
  });
}

/** Calls someone asked us to make later. Each is taken off the list before ringing, so it can only ring once. */
async function dueCalls() {
  if (live()?.calls !== 'phone') return;
  for (const c of await db('delete from callbacks where due <= now() returning *')) {
    const { mom } = (await mother(c.user_id)) ?? {};
    if (!mom) continue;
    if (inHours(mom.hours)) await startCall(c.user_id, c.target).catch((e) => console.error('A promised call did not start:', e.message));
    // The server was off at the promised time. Wait for her next free hours rather than ring late.
    else await callLater(c.user_id, c.target).catch(() => {});
  }
}

export async function tick() {
  await dueCalls();
  for (const c of await db(`select id from calls where created > now() - interval '1 day' and (status in ('ringing', 'live', 'ended') or (status = 'done' and clips = 'pending')) order by created limit 10`)) await advance(c.id);
}
