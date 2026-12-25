'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useOffline } from '@/lib/hooks';
import { inHours, nextSlot, timeThere } from '@/lib/hours';
import { refresh, saved, update, useApp } from '@/lib/store';
import { toast } from './shell';
import { Button, Sheet, useSheet } from './ui';

/** Checks what must be true before Mom's phone rings: her permission, her hours, the internet. */
export function useCallGate() {
  const router = useRouter();
  const offline = useOffline();
  const { mom, preview, live } = useApp();
  const [href, setHref] = useState('');
  const [busy, setBusy] = useState(false);
  const sheet = useSheet<'permission' | 'late' | 'offline'>();
  const [dish, setDish] = useState('');
  const name = mom?.name ?? 'Mummy';
  const when = live ? nextSlot(mom?.hours ?? '').label : `Tomorrow at ${mom?.hours.startsWith('11') ? '11 am' : '5 pm'}`;
  const target = (h: string) => Object.fromEntries(new URLSearchParams(h.split('?')[1]));
  // Her phone rings because of this tap, never because a page was opened or reloaded.
  const ring = async (h: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await saved();
      const { id } = await api('/api/calls', { json: target(h) });
      router.push(`${h}&id=${id}`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const later = async () => {
    try {
      const c = await api('/api/calls/later', { json: target(href) });
      toast(`We’ll call ${c.when.toLowerCase()}`);
      await refresh();
      sheet.go('/recipes');
    } catch (e) {
      toast((e as Error).message);
    }
  };
  return {
    busy,
    call: (href: string, about: string) => {
      setDish(about);
      setHref(href);
      if (!mom) return router.push('/mummy/new');
      if (!mom.consent.call) return sheet.open('permission');
      if (offline) return sheet.open('offline');
      if (live ? live.calls === 'phone' && !inHours(mom.hours) : preview.lateNight) return sheet.open('late');
      if (live) return void ring(href);
      router.push(href);
    },
    sheet: sheet.name && (
      <Sheet title={{ permission: `Has ${name} agreed to calls?`, late: live ? `It’s ${timeThere()} for her` : 'It’s 10:40 at night', offline: 'You’re offline' }[sheet.name]} onClose={() => sheet.close()}>
        {sheet.name === 'permission' && (
          <>
            <p className="type-body">We call only after she says yes. Ask her, then turn it on.</p>
            <Button block onClick={() => sheet.go('/mummy/permission')}>Her permission</Button>
          </>
        )}
        {sheet.name === 'offline' && <p className="type-body">Calls need internet. Your saved recipes still work.</p>}
        {sheet.name === 'late' && (
          <>
            <p className="type-body">{name} picked {mom?.hours} for calls. We can ask her then.</p>
            <Button icon="clock" block onClick={() => { if (live) return void later(); update((s) => ({ ...s, callbacks: [...s.callbacks.filter((c) => c.recipe !== dish), { recipe: dish, when }] })); sheet.go('/recipes'); }}>{when}</Button>
          </>
        )}
        <Button variant="secondary" block onClick={() => sheet.close()}>{sheet.name === 'offline' ? 'OK' : 'Not now'}</Button>
      </Sheet>
    ),
  };
}
