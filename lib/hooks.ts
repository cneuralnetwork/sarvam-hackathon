'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from './api';
import { getState, saved, update, useApp } from './store';

/** Offline for real, or because Preview states says so. */
export function useOffline() {
  const { preview } = useApp();
  const online = useSyncExternalStore(
    (l) => {
      window.addEventListener('online', l);
      window.addEventListener('offline', l);
      return () => {
        window.removeEventListener('online', l);
        window.removeEventListener('offline', l);
      };
    },
    () => navigator.onLine,
    () => true,
  );
  return preview.offline || !online;
}

/** Keeps the screen on where the browser allows it. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (gone) void lock.release();
      } catch {
        /* Low battery or not allowed: cooking still works. */
      }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [on]);
}

let audio: AudioContext | null = null;
/** Browsers allow sound only after a tap, so "Start cooking" and "Start timer" call this. */
export function unlockSound() {
  audio ??= new AudioContext();
  void audio.resume();
}
function beep() {
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.frequency.value = 880;
  g.gain.setValueAtTime(0.2, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.5);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + 0.5);
}

export const startTimer = (label: string, minutes: number) => {
  unlockSound();
  update((s) => ({ ...s, timer: { label, endsAt: Date.now() + minutes * 60_000 } }));
};
export const stopTimer = () => update((s) => ({ ...s, timer: null }));
export const toggleTimer = () =>
  update((s) => {
    const t = s.timer;
    if (!t) return s;
    return { ...s, timer: t.pausedLeft === undefined ? { ...t, pausedLeft: Math.max(0, t.endsAt - Date.now()) } : { label: t.label, endsAt: Date.now() + t.pausedLeft } };
  });

export function useTimer() {
  const { timer } = useApp();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!timer) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [timer]);
  const left = timer ? Math.max(0, timer.pausedLeft ?? timer.endsAt - now) : 0;
  const done = !!timer && left === 0;
  useEffect(() => {
    if (!done) return;
    const ring = () => {
      beep();
      navigator.vibrate?.(300);
    };
    ring();
    const t = setInterval(ring, 1500);
    return () => clearInterval(t);
  }, [done]);
  if (!timer) return null;
  const s = Math.ceil(left / 1000);
  return { label: timer.label, time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, done, paused: timer.pausedLeft !== undefined };
}

/** A link for Mom's own phone. With a server it is private and expires; in the sample it is a plain page. */
export async function shareWithHer(title: string, what: { kind: 'permission' } | { mode: string; dish?: string; recipe?: string }, samplePath: string) {
  if (!getState().live) return share(title, samplePath);
  try {
    await saved();
    return await share(title, (await api('/api/links', { json: what })).path);
  } catch (e) {
    return (e as Error).message;
  }
}

/** Shares with the phone's own share sheet, or copies the link. Resolves to a message to show, if any. */
export async function share(title: string, path: string) {
  const url = window.location.origin + path;
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return null;
    }
    await navigator.clipboard.writeText(url);
    return 'Link copied';
  } catch (e) {
    // Mom's private links aren't in the address bar, so show the link itself.
    if ((e as Error).name !== 'AbortError' && path.startsWith('/m/')) {
      window.prompt('Copy this link for her', url);
      return null;
    }
    return (e as Error).name === 'AbortError' ? null : 'Couldn’t share. Copy the address from your browser.';
  }
}
