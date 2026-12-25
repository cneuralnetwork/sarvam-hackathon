'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { unlockPlayer } from '@/lib/audio';
import { hydrate, onTrouble, refresh, useApp, useReady } from '@/lib/store';
import { stopTimer, toggleTimer, useTimer } from '@/lib/hooks';
import { IconButton } from './ui';

/** Waits for this browser's saved data, then shows the page. Also applies the theme. */
export function Shell({ children }: { children: ReactNode }) {
  const ready = useReady();
  const { settings, live } = useApp();
  const path = usePathname();
  useEffect(() => {
    onTrouble(toast);
    hydrate();
    window.addEventListener('click', unlockPlayer, { once: true, capture: true });
  }, []);
  // Calls finish and recordings arrive in the background, so look again on every page and every return.
  useEffect(() => {
    if (!live || !ready) return;
    void refresh();
    const back = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [!!live, ready, path]);
  useEffect(() => {
    if (!ready) return;
    const light = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      document.documentElement.dataset.theme = settings.theme === 'system' ? (light.matches ? 'light' : 'dark') : settings.theme;
    };
    apply();
    light.addEventListener('change', apply);
    return () => light.removeEventListener('change', apply);
  }, [ready, settings.theme]);
  return (
    <>
      {ready ? children : <div className="as-screen" aria-busy />}
      <Toaster />
    </>
  );
}

let show: (m: string) => void = () => {};
/** A short message that goes away by itself. */
export const toast = (m: string | null) => m && show(m);
function Toaster() {
  const [m, setM] = useState<string | null>(null);
  useEffect(() => {
    show = setM;
  }, []);
  useEffect(() => {
    if (!m) return;
    const t = setTimeout(() => setM(null), 2800);
    return () => clearTimeout(t);
  }, [m]);
  return <div className="as-toast type-label" role="status" hidden={!m}>{m}</div>;
}

export function TimerBar() {
  const t = useTimer();
  if (!t) return null;
  return (
    <div className={t.done ? 'as-timer is-done' : 'as-timer'} role={t.done ? 'alert' : undefined}>
      <div className="as-grow">
        <div className="type-caption as-muted">{t.label}</div>
        <div className="type-title as-tnum">{t.done ? 'Time’s up' : t.time}</div>
      </div>
      {!t.done && <IconButton icon="close" label="Stop timer" onClick={stopTimer} />}
      <IconButton size="cook" icon={t.done ? 'check' : t.paused ? 'play' : 'pause'} label={t.done ? 'Stop alarm' : t.paused ? 'Resume' : 'Pause'} onClick={t.done ? stopTimer : toggleTimer} />
    </div>
  );
}
