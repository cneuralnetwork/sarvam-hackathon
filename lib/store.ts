'use client';
/* One small store. With a Sarvam key on the server, the server holds the truth and this keeps a copy for offline cooking.
   Without one, sample content lives only in this browser. */
import { useSyncExternalStore } from 'react';
import { api } from './api';
import { emptyState, newMom, sampleMom, sampleRecipes } from './sample';
import type { Mom, Preview, Recipe, Settings, State } from './types';

const KEY = 'andaaz-se';
let state: State = emptyState;
let ready = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function hydrate() {
  if (ready) return;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved) state = { ...emptyState, ...saved, settings: { ...emptyState.settings, ...saved.settings }, preview: { ...emptyState.preview, ...saved.preview } };
  } catch {
    /* A broken save starts fresh. */
  }
  const show = () => {
    if (ready) return;
    ready = true;
    emit();
  };
  // A saved copy shows at once. The first visit waits briefly to learn which kind of server this is.
  if (state.live) show();
  else setTimeout(show, 2500);
  void refresh().finally(show);
}

export function update(fn: (s: State) => State) {
  state = fn(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* Private mode: keep going in memory. */
  }
  emit();
}

export const getState = () => state;
export const useApp = () => useSyncExternalStore(subscribe, () => state, () => emptyState);
export const useReady = () => useSyncExternalStore(subscribe, () => ready, () => false);

/* ---------- the server ---------- */

let tell: (message: string) => void = () => {};
/** Where to show a save that failed. */
export const onTrouble = (fn: (message: string) => void) => void (tell = fn);

let queue: Promise<unknown> = Promise.resolve();
let writes = 0;
let waiting = 0;
/** Saves happen one at a time and in order. If one fails, we show what the server really has. */
function send(fn: () => Promise<unknown>) {
  if (!state.live) return;
  writes++;
  waiting++;
  queue = queue.then(fn).then(
    () => void waiting--,
    (e: Error) => {
      waiting--;
      tell(e.message);
      return refresh();
    },
  );
}
/** Resolves once everything changed on screen is saved. */
export const saved = () => queue;

export async function refresh() {
  const before = writes;
  let r: Pick<State, 'live' | 'signedIn' | 'mom' | 'recipes' | 'callbacks'>;
  try {
    r = await api('/api/state');
  } catch {
    return; // Offline: the saved copy is what we have.
  }
  // Something was changed here while we were asking. Keep that; its own save will settle it.
  if (writes !== before || waiting) return;
  if (r.live) update((s) => ({ ...s, ...r }));
  else if (state.live) update((s) => ({ ...emptyState, settings: s.settings }));
}

/* ---------- changes ---------- */

export const setMom = (patch: Partial<Mom>) => {
  update((s) => ({ ...s, signedIn: s.signedIn || !!s.live, mom: { ...(s.mom ?? newMom), ...patch } }));
  send(() => api('/api/mom', { method: 'PUT', json: patch }));
};
export const setSettings = (patch: Partial<Settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
export const setPreview = (patch: Partial<Preview>) => update((s) => ({ ...s, preview: { ...s.preview, ...patch } }));
/** Removes every recording and the copied voice. Recipes stay as text. */
export const deleteVoice = () => {
  update((s) => ({
    ...s,
    mom: s.mom && { ...s.mom, voice: 'none', consent: { ...s.mom.consent, voice: false } },
    recipes: s.recipes.map((r) => ({
      ...r,
      tip: r.tip && { ...r.tip, source: { ...r.tip.source, deleted: true } },
      facts: r.facts.map((f) => (f.source?.kind === 'call' ? { ...f, source: { ...f.source, deleted: true } } : f)),
    })),
  }));
  send(async () => {
    const { complete } = await api('/api/voice', { method: 'DELETE' });
    if (!complete) tell('Recordings deleted. Sarvam hasn’t removed the copy yet, so we’ll keep trying.');
  });
};
export const setRecipe = (id: string, fn: (r: Recipe) => Recipe) => {
  const old = state.recipes.find((r) => r.id === id);
  if (!old) return;
  const next = fn(old);
  update((s) => ({ ...s, recipes: s.recipes.map((r) => (r.id === id ? next : r)) }));
  const was = new Map(old.facts.map((f) => [f.id, f]));
  const dismissed = Object.fromEntries(next.facts.filter((f) => was.has(f.id) && !!f.dismissed !== !!was.get(f.id)!.dismissed).map((f) => [f.id, !!f.dismissed]));
  const added = next.facts.find((f) => !was.has(f.id));
  const change = { ...(next.cookFor !== old.cookFor ? { cookFor: next.cookFor } : {}), ...(Object.keys(dismissed).length ? { dismissed } : {}), ...(added ? { ask: { id: added.id, question: added.question } } : {}) };
  if (Object.keys(change).length) send(() => api(`/api/recipes/${encodeURIComponent(id)}`, { method: 'PATCH', json: change }));
};
export const addRecipe = (r: Recipe) => update((s) => ({ ...s, recipes: [r, ...s.recipes] }));
export const removeRecipe = (id: string) => {
  update((s) => ({ ...s, recipes: s.recipes.filter((r) => r.id !== id) }));
  send(() => api(`/api/recipes/${encodeURIComponent(id)}`, { method: 'DELETE' }));
};
export const loadSamples = () => update((s) => ({ ...s, signedIn: true, mom: sampleMom, recipes: sampleRecipes }));
/** Deletes everything. Rejects if the server could not finish. */
export async function startOver() {
  if (state.live) await api('/api/account', { method: 'DELETE' });
  update((s) => ({ ...emptyState, live: s.live, settings: { ...emptyState.settings, theme: s.settings.theme } }));
}

/* The scan in progress. Photos stay in memory and are never saved. */
export type Page = { id: string; name: string; parts: (string | { id: string; word: string })[] };
type Scan = { photos: string[]; fixed: Record<string, string>; /** What the server read. */ page?: Page };
let scan: Scan = { photos: [], fixed: {} };
export const useScan = () => useSyncExternalStore(subscribe, () => scan, () => scan);
export const setScan = (patch: Partial<Scan>) => {
  scan = { ...scan, ...patch };
  emit();
};
