/* What Cook Mode says out loud. Only text from the person's own recipes is ever spoken, never text a browser sends. */
import { languageOf } from '../languages';
import { valueOf } from '../recipe';
import type { Mom, Recipe } from '../types';
import { db } from './db';
import { forgetCopies, mustHaveMother, recipe } from './family';
import { hash, Oops, spend } from './http';
import { createVoice, removeVoice, speak, speakAs } from './sarvam';

/** Makes the copy the first time it is needed, and only with her yes. */
async function copyOf(userId: string): Promise<string> {
  const { mom, voiceId, hasSample } = await mustHaveMother(userId);
  if (!mom.consent.voice || !mom.consent.record) throw new Oops(`${mom.name} hasn’t agreed to a copy of her voice.`, 403);
  if (voiceId && !voiceId.startsWith('creating:')) return voiceId;
  if (!hasSample) throw new Oops(`We need about 10 seconds of ${mom.name} talking. One more call will do it.`, 409);
  const claim = `creating:${Date.now()}`;
  const [mine] = await db(`update moms set voice_id = $2 where user_id = $1 and (voice_id is null or (voice_id like 'creating:%' and split_part(voice_id, ':', 2)::bigint < $3)) returning sample`, [userId, claim, Date.now() - 180_000]);
  if (!mine) throw new Oops('Her voice is still being made. Try again in a few seconds.', 409);
  let made: string | undefined;
  try {
    await spend('clone', userId);
    // No names leave the app: Sarvam sees a random-looking label.
    made = await createVoice(Buffer.from(mine.sample), `andaaz-${hash(userId).slice(0, 10)}`, languageOf(mom.language).code);
  } finally {
    const saved = await db('update moms set voice_id = $2 where user_id = $1 and voice_id = $3 returning user_id', [userId, made ?? null, claim]);
    // The account was deleted while the copy was being made.
    if (made && !saved.length) await removeVoice(made);
  }
  if (!(await mustHaveMother(userId)).mom.consent.voice) {
    await forgetCopies(userId);
    throw new Oops(`${mom.name} hasn’t agreed to a copy of her voice.`, 403);
  }
  return made!;
}

export type Say = { recipe?: string; step?: number; fact?: string; hello?: boolean };

const HELLO: Record<string, string> = { 'hi-IN': 'चलो बेटा, आज साथ में खाना बनाते हैं। आराम से करना, जल्दी नहीं है।', 'en-IN': 'Come, let’s cook together today. Take your time, there is no hurry.' };

function wordsFor(r: Recipe, say: Say) {
  if (say.step) {
    const s = r.steps[say.step - 1];
    return s && (s.say ?? s.text);
  }
  const f = r.facts.find((x) => x.id === say.fact);
  if (!f || (f.status !== 'confirmed' && !f.quote)) return;
  if (f.status !== 'confirmed') return f.quote;
  const scale = (r.cookFor ?? r.servings) / r.servings;
  if (f.qty === undefined) return f.source?.kind === 'call' && f.quote ? f.quote : valueOf(f);
  return `${Math.max(0.25, Math.round(f.qty * scale * 4) / 4)} ${f.unitSay ?? f.unit ?? ''}`.trim();
}

export async function say(userId: string, want: Say): Promise<{ audio: Buffer; mime: string }> {
  const { mom, voiceId } = await mustHaveMother(userId);
  const { code } = languageOf(mom.language);
  const words = want.hello ? (HELLO[code] ?? HELLO['hi-IN']) : wordsFor(await recipe(userId, want.recipe ?? ''), want);
  if (!words) throw new Oops('There is nothing to say for that.', 404);
  const hers = want.hello || (mom.voice === 'ready' && !!voiceId && mom.consent.voice);
  const voice = hers ? await copyOf(userId) : 'app';
  const key = hash([userId, voice, code, words].join('\n'));
  const [old] = await db('select mime, audio from speech where key = $1', [key]);
  if (old) return { audio: Buffer.from(old.audio), mime: old.mime };
  await spend('speak', userId);
  const audio = hers ? await speakAs(voice, words, code) : await speak(words, code);
  if (!audio.length) throw new Oops('Sarvam sent back no sound. Try again.', 502);
  const mime = 'audio/mpeg';
  await db(`insert into speech (key, user_id, mime, audio) values ($1, $2, $3, $4) on conflict do nothing`, [key, userId, mime, audio]);
  return { audio, mime };
}

export async function clip(userId: string, id: string): Promise<Buffer> {
  const mom: Mom = (await mustHaveMother(userId)).mom;
  if (!mom.consent.record) throw new Oops(`${mom.name} hasn’t agreed to recordings.`, 403);
  const [row] = await db('select audio from clips where id = $1 and user_id = $2', [id, userId]);
  if (!row) throw new Oops('That recording isn’t here any more.', 404);
  return Buffer.from(row.audio);
}
