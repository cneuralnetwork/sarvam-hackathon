'use client';
import { shareWithHer } from '@/lib/hooks';
import { setMom, useApp } from '@/lib/store';
import { toast } from './shell';
import { Button, ConsentRow, List } from './ui';

export function ConsentRows() {
  const { mom } = useApp();
  if (!mom) return null;
  const set = (k: keyof typeof mom.consent) => (on: boolean) =>
    setMom({ consent: { ...mom.consent, [k]: on, ...(k === 'record' && !on ? { voice: false } : {}) }, ...((k === 'voice' || k === 'record') && !on && mom.voice === 'ready' ? { voice: 'none' as const } : {}) });
  return (
    <>
      <List>
        <ConsentRow title="Can call her" on={mom.consent.call} onChange={set('call')}>An AI calls, only in the hours she picks.</ConsentRow>
        <ConsentRow title="Can record calls" on={mom.consent.record} onChange={set('record')}>So you hear her real words again.</ConsentRow>
        <ConsentRow title="Can copy her voice" on={mom.consent.voice} onChange={(on) => { if (on && !mom.consent.record) return toast('Copying her voice needs recordings first'); set('voice')(on); }}>Reads recipes aloud, only in your family.</ConsentRow>
      </List>
      <Button variant="quiet" onClick={async () => toast(await shareWithHer('Andaaz Se', { kind: 'permission' }, '/m/permission'))}>Send her a link to decide</Button>
    </>
  );
}
