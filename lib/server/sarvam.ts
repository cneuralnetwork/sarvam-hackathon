/* Sarvam's APIs, called exactly as documented at docs.sarvam.ai (checked 25 Dec 2026). */
import { env } from './env';
import { Oops } from './http';

export class SarvamError extends Error {
  constructor(public status: number, public code: string, detail: string) {
    super(`Sarvam ${status} ${code}: ${detail}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retries when Sarvam is busy or down. Never retries a request that could ring a phone twice. */
async function send(url: string, init: RequestInit & { timeout?: number; once?: boolean }) {
  const { timeout = 60_000, once, ...rest } = init;
  for (let n = 1; ; n++) {
    let res: Response | undefined;
    let problem: unknown;
    try {
      res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeout) });
    } catch (e) {
      problem = e;
    }
    if (res?.ok) return res;
    const again = !once && n < 3 && (!res || res.status === 429 || res.status >= 500);
    if (again) {
      const after = Number(res?.headers.get('retry-after'));
      await sleep(Math.min(after > 0 ? after * 1000 : 600 * 2 ** n, 8000));
      continue;
    }
    if (!res) throw new SarvamError(0, 'unreachable', String((problem as Error)?.message ?? problem));
    const text = await res.text().catch(() => '');
    let code = '';
    try {
      code = JSON.parse(text)?.error?.code ?? '';
    } catch {
      /* not JSON */
    }
    throw new SarvamError(res.status, code, text.slice(0, 300));
  }
}

const api = (path: string, init: Parameters<typeof send>[1] = {}) =>
  send(env.api() + path, { ...init, headers: { 'api-subscription-key': env.key() ?? '', ...(typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}), ...init.headers } });
const post = async (path: string, data: unknown, timeout?: number) => (await api(path, { method: 'POST', body: JSON.stringify(data), timeout })).json();

/** Turns a Sarvam failure into a sentence the person can act on. The detail goes to the server log. */
export function explain(e: unknown): Oops {
  if (e instanceof Oops) return e;
  console.error(e);
  if (!(e instanceof SarvamError)) return new Oops('Something went wrong on our side. Try again.', 500);
  if (e.status === 401 || e.status === 403) return new Oops('Sarvam didn’t accept the app’s key. Check it in .env.local.', 502);
  if (e.status === 402) return new Oops('The Sarvam account is out of credits.', 502);
  if (e.status === 429) return new Oops('Sarvam is busy. Try again in a minute.', 503);
  return new Oops('Sarvam couldn’t do that just now. Try again.', 502);
}

/* ---------- language ---------- */

export type Message = { role: 'system' | 'user' | 'assistant'; content: string };

export async function chatJson(messages: Message[], name: string, schema: object, opts: { fast?: boolean; timeout?: number } = {}): Promise<{ raw: string; data: any }> {
  const r = await post(
    '/v2/chat/completions',
    {
      model: opts.fast ? 'sarvam-105b-conversations' : 'sarvam-105b',
      messages,
      temperature: 0.1,
      // Thinking counts towards this, so a small number can come back empty.
      max_tokens: opts.fast ? 1500 : 12_000,
      ...(opts.fast ? {} : { reasoning_effort: 'medium' }),
      response_format: { type: 'json_schema', json_schema: { name, schema, strict: true } },
    },
    opts.timeout ?? 120_000,
  );
  const choice = r.choices?.[0];
  const raw = choice?.message?.content ?? '';
  try {
    if (choice?.finish_reason === 'length') throw new Error('cut short');
    return { raw, data: JSON.parse(raw) };
  } catch {
    return { raw, data: null };
  }
}

export type Question =
  | { type: 'noul'; instructions: string }
  | { type: 'choice'; instructions: string; criteria: Record<string, string> };
export type Decision = { noul?: number; choice?: string; confidence?: number; probabilities?: Record<string, number> };
export const decide = async (state: unknown, questions: Record<string, Question>, timeout?: number): Promise<Record<string, Decision>> =>
  (await post('/v2/systemone', { model: 'sarvam-prism', state, questions }, timeout)).answers ?? {};

export const translate = async (text: string, to: string): Promise<string> => (await post('/translate', { input: text, source_language_code: 'en-IN', target_language_code: to, model: 'sarvam-translate:v1' }, 15_000)).translated_text;

/* ---------- speech ---------- */

const file = (data: Uint8Array, type: string) => new Blob([data as BlobPart], { type });

export async function transcribe(wav: Uint8Array, opts: { language?: string; words?: boolean; keyterms?: string[] } = {}) {
  const f = new FormData();
  f.set('file', file(wav, 'audio/wav'), 'audio.wav');
  f.set('model', 'saaras:v4');
  f.set('mode', 'transcribe');
  f.set('language_code', opts.language ?? 'unknown');
  if (opts.words) f.set('timestamp_granularity', 'word');
  for (const k of (opts.keyterms ?? []).slice(0, 50)) f.append('keyterms', k.slice(0, 64));
  const r = await (await api('/speech-to-text', { method: 'POST', body: f })).json();
  return { text: String(r.transcript ?? ''), words: (r.words ?? []) as { text: string; start: number | null; end: number | null }[] };
}

const SPOKEN = ['bn-IN', 'en-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN'];
export async function speak(text: string, language: string): Promise<Buffer> {
  const r = await post('/text-to-speech', {
    model: 'bulbul:v4-flash',
    text: text.slice(0, 2500),
    // Bulbul has no Assamese voice.
    language_code: SPOKEN.includes(language) ? language : 'hi-IN',
    ...(env.speaker() ? { speaker: env.speaker() } : {}),
    output_audio_codec: 'mp3',
    pace: 0.95,
  });
  return Buffer.from(r.audios?.[0] ?? '', 'base64');
}

export async function createVoice(wav: Uint8Array, name: string, language: string): Promise<string> {
  const f = new FormData();
  f.set('file', file(wav, 'audio/wav'), 'voice.wav');
  f.set('name', name);
  f.set('language', language);
  f.set('style', 'conversational');
  // Once only: a retry could leave a second copy of her voice behind.
  const r = await (await api('/voices/create', { method: 'POST', body: f, timeout: 120_000, once: true })).json();
  if (!r.data?.voice_id) throw new SarvamError(502, 'no_voice', 'no voice_id in the reply');
  return r.data.voice_id;
}
export async function speakAs(voice: string, text: string, language: string): Promise<Buffer> {
  const f = new FormData();
  f.set('voice_id', voice);
  f.set('text', text.slice(0, 1000));
  f.set('language_code', language);
  f.set('output_audio_codec', 'mp3');
  const r = await (await api('/voices/clone', { method: 'POST', body: f })).json();
  return Buffer.from(r.audio_b64 ?? '', 'base64');
}
export async function removeVoice(voice: string) {
  try {
    await api(`/voices/delete/${encodeURIComponent(voice)}`, { method: 'DELETE' });
  } catch (e) {
    if (!(e instanceof SarvamError && e.status === 404)) throw e;
  }
}

/* ---------- notebook pages ---------- */

export async function startParse(pages: Blob[], language: string, once: string): Promise<string> {
  const f = new FormData();
  pages.forEach((p, i) => f.append('file', p, `page-${i + 1}.${p.type === 'image/png' ? 'png' : 'jpg'}`));
  f.set('language', language);
  f.set('content_type', 'handwritten');
  f.set('output_format', 'md');
  return (await (await api('/doc-ai/v1/job/parse', { method: 'POST', body: f, headers: { 'idempotency-key': once }, timeout: 120_000 })).json()).job_id;
}
export type ParseStatus = { status: string; usage?: { pages_processed?: number; pages_total?: number }; documents?: { filename?: string; status: string; error?: { code: string } }[] };
export const parseStatus = async (job: string): Promise<ParseStatus> => (await api(`/doc-ai/v1/job/${encodeURIComponent(job)}/status`)).json();
/** The text of each photo, in the order they were taken. */
export async function parseText(job: string, count: number): Promise<string[]> {
  const r = await (await api(`/doc-ai/v1/job/${encodeURIComponent(job)}/results`)).json();
  const out = Array<string>(count).fill('');
  for (const [i, d] of (r.documents ?? []).entries()) {
    const n = Number(/page-(\d+)/.exec(d.filename ?? '')?.[1] ?? i + 1) - 1;
    if (n < 0 || n >= count) continue;
    out[n] = (d.pages ?? [])
      .flatMap((p: any) => [...(p.blocks ?? [])].sort((a: any, b: any) => (a.reading_order ?? 0) - (b.reading_order ?? 0)))
      .map((b: any) => String(b.text ?? '').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
  }
  return out;
}

/* ---------- the calling agent ---------- */

const agent = () => {
  const a = env.agent();
  if (!a) throw new Oops('Calls aren’t set up yet.', 503);
  return a;
};
const apps = (path: string, init: Parameters<typeof send>[1] = {}) =>
  send(env.apps() + path, { ...init, headers: { 'X-API-Key': agent().key, ...(typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}), ...init.headers } });
const analytics = (path: string) => {
  const a = agent();
  return `/analytics/v1/${a.org}/${a.workspace}/${a.app}/${path}`;
};

export async function ring(to: string, variables: Record<string, string>, opening: string, language: string, webhook?: { url: string; metadata: object }): Promise<string> {
  const [a, p] = [agent(), env.phone()!];
  const r = await apps(`/outbounds/v1/orgs/${a.org}/workspaces/${a.workspace}/outbounds`, {
    method: 'POST',
    once: true,
    body: JSON.stringify({
      app_config: { app_id: a.app, app_version: a.version, connection_config: { connection_id: p.connection, agent_phone_number: p.number }, agent_variables: variables, app_overrides: { initial_bot_message: opening, initial_language_name: language } },
      user_config: { user_phone_number: to },
      ...(webhook ? { webhook_config: webhook } : {}),
    }),
  });
  return (await r.json()).attempt_id;
}

/** The address the browser uses to open a call. The key stays here. */
export async function browserLine(): Promise<object> {
  const a = agent();
  const q = new URLSearchParams({ interaction_type: 'call', ...(a.version ? { version: String(a.version) } : {}) });
  return (await apps(`/app-runtime/orgs/${a.org}/workspaces/${a.workspace}/apps/${a.app}/url?${q}`)).json();
}

export type Attempt = { attempt_id?: string; interaction_id?: string; user_identifier?: string; connectivity_status?: string; end_datetime?: string; duration_in_seconds?: number; agent_variables?: Record<string, unknown> | null };
const utc = (ms: number) => new Date(ms).toISOString().slice(0, 19);
async function list(what: 'attempts' | 'interactions', since: number): Promise<Attempt[]> {
  const q = new URLSearchParams({ start_datetime: utc(since - 60_000), end_datetime: utc(Date.now() + 60_000), limit: '100', sort_by: 'attempted_at', sort_order: 'desc' });
  return (await (await apps(analytics(`${what}?${q}`))).json()).items ?? [];
}
export const findAttempt = async (id: string, since: number) => (await list('attempts', since)).find((a) => a.attempt_id === id);
/** A browser call carries our own call ID as its user, so it can only ever match the right one. */
export const findTalk = async (callId: string, since: number) => (await list('interactions', since)).find((a) => a.user_identifier === callId);

export type Turn = { who: 'mom' | 'ai'; text: string };
export async function transcript(interaction: string): Promise<Turn[]> {
  const r = await (await apps(analytics(`transcripts/${encodeURIComponent(interaction)}`))).json();
  return [...(r.messages ?? [])].sort((a: any, b: any) => a.turn_id - b.turn_id).filter((m: any) => m.content?.trim()).map((m: any) => ({ who: m.role === 'user' ? 'mom' : 'ai', text: m.content.trim() }));
}
export async function recording(interaction: string): Promise<Buffer | null> {
  try {
    return Buffer.from(await (await apps(analytics(`recordings/${encodeURIComponent(interaction)}`), { timeout: 120_000 })).arrayBuffer());
  } catch (e) {
    if (e instanceof SarvamError && e.status === 404) return null;
    throw e;
  }
}
