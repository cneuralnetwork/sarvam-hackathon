/* Just enough WAV: call recordings put Mom on the left channel and the agent on the right. */
export type Sound = { rate: number; data: Int16Array };

/** The first channel. */
export function readWav(b: Buffer): Sound {
  if (b.length < 44 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') throw new Error('Not a WAV file');
  let channels = 1;
  let rate = 16_000;
  for (let at = 12; at + 8 <= b.length; ) {
    const id = b.toString('latin1', at, at + 4);
    const size = b.readUInt32LE(at + 4);
    const from = at + 8;
    if (id === 'fmt ') {
      const format = b.readUInt16LE(from);
      channels = b.readUInt16LE(from + 2);
      rate = b.readUInt32LE(from + 4);
      if (![1, 0xfffe].includes(format) || b.readUInt16LE(from + 14) !== 16) throw new Error(`WAV format ${format} is not 16-bit PCM`);
    } else if (id === 'data') {
      // A streamed file can declare more than it holds.
      const n = Math.floor((Math.min(b.length, from + size) - from) / 2 / channels);
      const data = new Int16Array(n);
      for (let i = 0; i < n; i++) data[i] = b.readInt16LE(from + i * channels * 2);
      return { rate, data };
    }
    at = from + size + (size % 2);
  }
  throw new Error('WAV file has no audio');
}

export function writeWav({ rate, data }: Sound): Buffer {
  const b = Buffer.alloc(44 + data.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + data.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(data.length * 2, 40);
  for (let i = 0; i < data.length; i++) b.writeInt16LE(data[i], 44 + i * 2);
  return b;
}

export const cut = (s: Sound, start: number, end: number): Sound => ({ rate: s.rate, data: s.data.slice(Math.max(0, Math.floor(start * s.rate)), Math.min(s.data.length, Math.ceil(end * s.rate))) });

type Span = { start: number; end: number };
/** The stretches where someone is speaking, in seconds. */
export function speech(s: Sound): Span[] {
  const size = Math.floor(s.rate * 0.03);
  const level: number[] = [];
  for (let i = 0; i + size <= s.data.length; i += size) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += (s.data[j] / 32768) ** 2;
    level.push(Math.sqrt(sum / size));
  }
  const loud = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.97)] ?? 0;
  const bar = Math.max(0.006, loud * 0.12);
  const out: Span[] = [];
  level.forEach((v, i) => {
    if (v < bar) return;
    const at = (i * size) / s.rate;
    const last = out.at(-1);
    if (last && at - last.end < 0.6) last.end = at + 0.03;
    else out.push({ start: at, end: at + 0.03 });
  });
  return out.filter((x) => x.end - x.start > 0.15);
}

/** Pieces short enough for one transcription request, cut in the silences. */
export function pieces(spans: Span[], max = 27): Span[] {
  const out: Span[] = [];
  for (const s of spans.flatMap((x) => Array.from({ length: Math.ceil((x.end - x.start) / max) }, (_, i) => ({ start: x.start + i * max, end: Math.min(x.end, x.start + (i + 1) * max) })))) {
    const last = out.at(-1);
    if (last && s.end - last.start <= max) last.end = s.end;
    else out.push({ ...s });
  }
  return out;
}

/** 10 to 15 seconds of only her, which is what a copied voice is made from. null if she said too little. */
export function voiceSample(s: Sound, spans = speech(s)): Sound | null {
  const picked: Int16Array[] = [];
  let total = 0;
  for (const x of [...spans].sort((a, b) => b.end - b.start - (a.end - a.start))) {
    if (total >= 10 || x.end - x.start < 0.8) break;
    const part = cut(s, x.start, Math.min(x.end, x.start + 14 - total));
    picked.push(part.data);
    total += part.data.length / s.rate;
  }
  if (total < 10) return null;
  const data = new Int16Array(picked.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of picked) {
    data.set(p, at);
    at += p.length;
  }
  return { rate: s.rate, data };
}
