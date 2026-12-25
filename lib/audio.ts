'use client';
import { useEffect, useRef, useState } from 'react';

/* One player for the whole app, so two voices never talk at once. */
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
let player: HTMLAudioElement | null = null;
let stopLast: () => void = () => {};

/** Phones allow sound only after a tap. The first tap anywhere opens the player for good. */
export function unlockPlayer() {
  if (player) return;
  player = new Audio(SILENCE);
  void player.play().catch(() => {});
}

/** Plays a sound from our server. `done` gets a message if it could not play. Returns a stop function. */
export function play(url: string, done: (problem?: string) => void): () => void {
  stopLast();
  const el = (player ??= new Audio());
  const abort = new AbortController();
  let src = '';
  let over = false;
  const finish = (problem?: string, quiet = false) => {
    if (over) return;
    over = true;
    abort.abort();
    el.onended = el.onerror = null;
    if (src) {
      el.pause();
      URL.revokeObjectURL(src);
    }
    if (!quiet) done(problem);
  };
  stopLast = () => finish();
  (async () => {
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok) return finish((await res.json().catch(() => null))?.error ?? 'We couldn’t play that.');
    const blob = await res.blob();
    if (over) return;
    src = URL.createObjectURL(blob);
    el.onended = () => finish();
    el.onerror = () => finish('We couldn’t play that.');
    el.src = src;
    await el.play();
  })().catch((e: Error) => finish(e.name === 'NotAllowedError' ? 'Tap the screen once, then try again.' : 'We couldn’t play that.'));
  return () => finish(undefined, true);
}

/** A play and stop button's state. */
export function usePlay(onProblem: (m: string) => void) {
  const [on, setOn] = useState<string | null>(null);
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  return {
    on,
    toggle: (url: string) => {
      if (on === url) {
        stop.current();
        return setOn(null);
      }
      setOn(url);
      stop.current = play(url, (problem) => {
        setOn((now) => (now === url ? null : now));
        if (problem) onProblem(problem);
      });
    },
  };
}
