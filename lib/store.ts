'use client';
/* One small store, kept in this browser. Swap `update` for API calls when the backend exists. */
import { useSyncExternalStore } from 'react';
import { emptyState, sampleMom, sampleRecipes } from './sample';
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
  ready = true;
  emit();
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

export const setMom = (patch: Partial<Mom>) => update((s) => ({ ...s, mom: { ...(s.mom ?? { ...sampleMom, consent: { call: false, record: false, voice: false }, units: sampleMom.units.map((u) => ({ ...u, value: undefined, note: 'She hasn’t said yet' })) }), ...patch } }));
export const setSettings = (patch: Partial<Settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
export const setPreview = (patch: Partial<Preview>) => update((s) => ({ ...s, preview: { ...s.preview, ...patch } }));
/** Removes every recording and the copied voice. Recipes stay as text. */
export const deleteVoice = () =>
  update((s) => ({
    ...s,
    mom: s.mom && { ...s.mom, voice: 'none', consent: { ...s.mom.consent, voice: false } },
    recipes: s.recipes.map((r) => ({
      ...r,
      tip: r.tip && { ...r.tip, source: { ...r.tip.source, deleted: true } },
      facts: r.facts.map((f) => (f.source?.kind === 'call' ? { ...f, source: { ...f.source, deleted: true } } : f)),
    })),
  }));
export const setRecipe = (id: string, fn: (r: Recipe) => Recipe) => update((s) => ({ ...s, recipes: s.recipes.map((r) => (r.id === id ? fn(r) : r)) }));
export const addRecipe = (r: Recipe) => update((s) => ({ ...s, recipes: [r, ...s.recipes] }));
export const loadSamples = () => update((s) => ({ ...s, signedIn: true, mom: sampleMom, recipes: sampleRecipes }));
export const startOver = () => update((s) => ({ ...emptyState, settings: { ...emptyState.settings, theme: s.settings.theme } }));

/* The scan in progress. Photos stay in memory and are never saved. */
type Scan = { photos: string[]; fixed: Record<string, string> };
let scan: Scan = { photos: [], fixed: {} };
export const useScan = () => useSyncExternalStore(subscribe, () => scan, () => scan);
export const setScan = (patch: Partial<Scan>) => {
  scan = { ...scan, ...patch };
  emit();
};
