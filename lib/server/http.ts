/* What every route shares: errors people can read, sessions, and daily limits. */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { db } from './db';
import { env } from './env';

/** An error whose message is written for the person using the app. */
export class Oops extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

type Ctx<P> = { params: Promise<P> };
export const route = <P = {}>(fn: (req: Request, params: P) => Promise<Response | object | void>) => async (req: Request, ctx: Ctx<P>) => {
  try {
    const out = await fn(req, await ctx.params);
    return out instanceof Response ? out : Response.json(out ?? { ok: true }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof Oops) return Response.json({ error: e.message }, { status: e.status });
    console.error(new URL(req.url).pathname, e);
    return Response.json({ error: 'Something went wrong on our side. Try again.' }, { status: 500 });
  }
};

/** Refuses writes that another website sent from this person's browser. */
export function sameSite(req: Request) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (origin && new URL(origin).host !== host) throw new Oops('This request came from another site.', 403);
}

export async function body(req: Request, max = 20_000): Promise<Record<string, any>> {
  sameSite(req);
  const text = await req.text();
  if (text.length > max) throw new Oops('That is too long.', 413);
  try {
    const v = text ? JSON.parse(text) : {};
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch {
    /* handled below */
  }
  throw new Oops('We couldn’t read that request.');
}

export const token = (bytes = 18) => randomBytes(bytes).toString('base64url');
export const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export const sign = (s: string) => createHmac('sha256', env.agentSecret() ?? '').update(s).digest('hex');
export const same = (a: string, b: string) => {
  const [x, y] = [Buffer.from(hash(a)), Buffer.from(hash(b))];
  return timingSafeEqual(x, y);
};

const COOKIE = 'andaaz';
export async function openSession(userId: string) {
  const t = token(32);
  await db('insert into sessions (token, user_id) values ($1, $2)', [hash(t), userId]);
  (await cookies()).set(COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: env.appUrl()?.startsWith('https:') ?? false, path: '/', maxAge: 60 * 60 * 24 * 365 });
}
export async function closeSession() {
  (await cookies()).delete(COOKIE);
}
export async function whoami(): Promise<string | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const [row] = await db('select user_id from sessions where token = $1', [hash(t)]);
  return row?.user_id ?? null;
}
export async function user() {
  const id = await whoami();
  if (!id) throw new Oops('Add Mummy first, or sign in with a code from your other phone.', 401);
  return id;
}

/** Each person's daily allowance, so one visitor can't spend all the credits. Everyone together gets 20 times that. */
const LIMITS = { call: 10, scan: 20, speak: 300, hear: 600, clone: 10, link: 30, code: 20, account: 200 };
export async function spend(kind: keyof typeof LIMITS, who: string) {
  const bump = async (key: string) => (await db('insert into usage (key, day, n) values ($1, current_date, 1) on conflict (key, day) do update set n = usage.n + 1 returning n', [key]))[0].n as number;
  if ((await bump(`${kind}:${who}`)) > LIMITS[kind] || (await bump(`${kind}:*`)) > LIMITS[kind] * 20) throw new Oops('That’s the limit for today. Try again tomorrow.', 429);
}
export const visitor = (req: Request) => hash(req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local').slice(0, 16);
