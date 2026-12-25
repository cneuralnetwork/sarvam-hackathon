'use client';
import { useEffect, useRef, useState } from 'react';

const RATE = 16_000;
function toWav(chunks: Float32Array[]) {
  const n = chunks.reduce((a, c) => a + c.length, 0);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, 'data');
  v.setUint32(40, n * 2, true);
  let at = 44;
  for (const c of chunks) for (const x of c) (v.setInt16(at, Math.max(-1, Math.min(1, x)) * 32767, true), (at += 2));
  return new Blob([v], { type: 'audio/wav' });
}

/** Listens for a sentence and hands it over as a short recording. `awake` is off while the app itself is speaking.
    Nothing leaves the phone until someone speaks louder than the kitchen. */
export function useMic(on: boolean, awake: boolean, onSentence: (wav: Blob) => void) {
  const [blocked, setBlocked] = useState(false);
  const live = useRef({ awake, onSentence });
  live.current = { awake, onSentence };
  useEffect(() => {
    if (!on) return;
    let closed = false;
    let ctx: AudioContext | undefined;
    let stream: MediaStream | undefined;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
        if (closed) return stream.getTracks().forEach((t) => t.stop());
        ctx = new AudioContext({ sampleRate: RATE });
        await ctx.audioWorklet.addModule('/mic.js');
        if (closed) return void ctx.close();
        const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0 });
        ctx.createMediaStreamSource(stream).connect(node);
        void ctx.resume();
        setBlocked(false);

        const per = 128 / RATE;
        let floor = 0.01; // How loud the kitchen is, learnt as we go.
        let level = 0;
        let before: Float32Array[] = []; // The half second before speech, so the first word is not cut.
        let said: Float32Array[] | null = null;
        let quiet = 0;
        let loud = 0;
        node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
          if (!live.current.awake) {
            [before, said, quiet, loud] = [[], null, 0, 0];
            return;
          }
          let sum = 0;
          for (const x of data) sum += x * x;
          level += (Math.sqrt(sum / data.length) - level) * 0.1;
          const talking = level > Math.max(0.012, floor * 2.8);
          if (!said) {
            floor += (level - floor) * (level < floor ? 0.02 : 0.0008);
            before.push(data);
            if (before.length * per > 0.5) before.shift();
            loud = talking ? loud + per : 0;
            if (loud > 0.12) [said, before, quiet] = [before, [], 0];
            return;
          }
          said.push(data);
          if (talking) loud += per;
          quiet = talking ? 0 : quiet + per;
          const length = said.length * per;
          if (quiet < 0.7 && length < 10) return;
          // A clang or a cough is over in a moment. Steady noise becomes the new normal.
          if (length >= 10) floor = level;
          if (loud > 0.3) live.current.onSentence(toWav(said));
          [said, quiet, loud] = [null, 0, 0];
        };
      } catch {
        if (!closed) setBlocked(true);
      }
    })();
    return () => {
      closed = true;
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close().catch(() => {});
    };
  }, [on]);
  return blocked;
}
