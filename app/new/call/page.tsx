'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from '@/components/shell';
import { useCallGate } from '@/components/call-gate';
import { AppBar, Banner, Button, List, Row, Said, Screen, TextField } from '@/components/ui';
import { shareWithHer } from '@/lib/hooks';
import { greeting } from '@/lib/sample';
import { slug } from '@/lib/recipe';
import { useApp } from '@/lib/store';

export default function CallSetup() {
  const router = useRouter();
  const { mom, live } = useApp();
  const [dish, setDish] = useState('');
  const [error, setError] = useState<string>();
  const gate = useCallGate();
  const name = dish.trim();
  const need = () => {
    if (!name) setError('Which dish should we ask about?');
    return !!name;
  };
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (need()) gate.call(`/call?mode=capture&dish=${encodeURIComponent(name)}`, name); }}>
      <Screen top={<AppBar title={`Ask ${mom?.name ?? 'Mummy'}`} parent="/new" />} bottom={<Button type="submit" icon="phone" block disabled={gate.busy}>Call {mom?.name ?? 'Mummy'}</Button>}>
        <TextField label="Which dish?" placeholder="Bhindi" maxLength={60} autoComplete="off" value={dish} error={error} onChange={(e) => { setDish(e.target.value); setError(undefined); }} />
        <List>
          <Row title={mom?.name ?? 'Mummy'} detail={mom ? `+91 ${mom.phone.slice(0, 5)} ${mom.phone.slice(5)}` : undefined} href="/mummy/new" />
          <Row title="Her hours" detail={mom?.hours} onClick={() => router.push('/mummy')} />
        </List>
        <Said>{greeting(name || 'Bhindi')}</Said>
        <Button variant="quiet" onClick={async () => { if (need()) toast(await shareWithHer(`${name} on Andaaz Se`, { mode: 'capture', dish: name }, `/m/${slug(name, [])}`)); }}>Send her a link instead</Button>
        {!live && <Banner>Preview: nobody is called. A sample conversation plays.</Banner>}
        {live?.calls === 'none' && <Banner tone="error">Calls aren’t set up yet. Scanning her notebook works.</Banner>}
        {gate.sheet}
      </Screen>
    </form>
  );
}
