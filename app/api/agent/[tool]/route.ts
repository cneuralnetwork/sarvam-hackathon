import { after } from 'next/server';
import { advance, callOver, getCall, saveLiveAnswer, setLive } from '@/lib/server/calls';
import { askBeforeGoodbye, keyOf } from '@/lib/server/engine';
import { env } from '@/lib/server/env';
import { Oops, route, same, sign } from '@/lib/server/http';

const read = async (req: Request) => {
  const text = await req.text();
  if (text.length > 500_000) throw new Oops('Too long', 413);
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw new Oops('Not JSON');
  }
};
const s = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v));

/** What Sarvam's agent calls. The setup for each one is in agent/README.md. */
export const POST = route<{ tool: string }>(async (req, { tool }) => {
  const secret = env.agentSecret();
  if (!secret) throw new Oops('AGENT_SECRET is not set', 503);
  const v = await read(req);

  if (tool === 'result') {
    // Sent when a phone call ends. Our own signature comes back inside it.
    const { call_id, check } = v.webhook_config?.metadata ?? {};
    if (typeof call_id !== 'string' || typeof check !== 'string' || !same(check, sign(call_id))) throw new Oops('Not ours', 401);
    const call = await getCall(call_id);
    if (call.attempt_id && v.attempt_id !== call.attempt_id) throw new Oops('Wrong call', 409);
    await callOver(call_id, v);
    after(() => advance(call_id));
    return;
  }

  if (!same(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) throw new Oops('Wrong secret', 401);
  const call = await getCall(s(v.call_id));
  if (tool === 'start') {
    await setLive(call.id);
    return;
  }
  if (tool === 'questions') {
    if (call.mode !== 'capture') return { questions: call.asked.filter((a) => !call.answers.some((x) => x.key === keyOf(a))).map((a) => a.fact.question) };
    // If this is slow or fails, the agent simply says goodbye.
    return { questions: await askBeforeGoodbye(s(v.transcript), call.title).catch(() => []) };
  }
  if (tool === 'answer') return { saved: s(v.her_words).trim() ? await saveLiveAnswer(call, s(v.question_id).replace(/^\[|\]$/g, ''), s(v.her_words).trim()) : false };
  throw new Oops('No such tool', 404);
});
