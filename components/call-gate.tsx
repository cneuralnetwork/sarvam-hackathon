'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOffline } from '@/lib/hooks';
import { update, useApp } from '@/lib/store';
import { Button, Sheet, useSheet } from './ui';

/** Checks what must be true before Mom's phone rings: her permission, her hours, the internet. */
export function useCallGate() {
  const router = useRouter();
  const offline = useOffline();
  const { mom, preview } = useApp();
  const sheet = useSheet<'permission' | 'late' | 'offline'>();
  const [dish, setDish] = useState('');
  const name = mom?.name ?? 'Mummy';
  const when = `Tomorrow at ${mom?.hours.startsWith('11') ? '11 am' : '5 pm'}`;
  return {
    call: (href: string, about: string) => {
      setDish(about);
      if (!mom) return router.push('/mummy/new');
      if (!mom.consent.call) return sheet.open('permission');
      if (offline) return sheet.open('offline');
      if (preview.lateNight) return sheet.open('late');
      router.push(href);
    },
    sheet: sheet.name && (
      <Sheet title={{ permission: `Has ${name} agreed to calls?`, late: 'It’s 10:40 at night', offline: 'You’re offline' }[sheet.name]} onClose={() => sheet.close()}>
        {sheet.name === 'permission' && (
          <>
            <p className="type-body">We call only after she says yes. Ask her, then turn it on.</p>
            <Button block onClick={() => sheet.go('/mummy/permission')}>Her permission</Button>
          </>
        )}
        {sheet.name === 'offline' && <p className="type-body">Calls need internet. Your saved recipes still work.</p>}
        {sheet.name === 'late' && (
          <>
            <p className="type-body">{name} picked {mom?.hours} for calls. We can ask her tomorrow.</p>
            <Button icon="clock" block onClick={() => { update((s) => ({ ...s, callbacks: [...s.callbacks.filter((c) => c.recipe !== dish), { recipe: dish, when }] })); sheet.go('/recipes'); }}>{when}</Button>
          </>
        )}
        <Button variant="secondary" block onClick={() => sheet.close()}>{sheet.name === 'offline' ? 'OK' : 'Not now'}</Button>
      </Sheet>
    ),
  };
}
