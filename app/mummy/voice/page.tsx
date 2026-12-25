'use client';
import { useEffect, useState } from 'react';
import { usePlay } from '@/lib/audio';
import { toast } from '@/components/shell';
import { AppBar, Button, Empty, List, Row, Screen, Sheet, Wave, useSheet } from '@/components/ui';
import { canPlay } from '@/lib/recipe';
import { deleteVoice, setMom, useApp } from '@/lib/store';

export default function Voice() {
  const { mom, recipes, live } = useApp();
  const real = usePlay(toast);
  const sheet = useSheet<'delete'>();
  const [playing, setPlaying] = useState<'copy' | 'real' | null>(null);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setPlaying(null), 3000);
    return () => clearTimeout(t);
  }, [playing]);
  const name = mom?.name ?? 'Mummy';
  const clip = recipes.flatMap((r) => r.facts).filter((f) => canPlay(mom, f.source) && f.source?.clip).sort((a, b) => (b.quote?.length ?? 0) - (a.quote?.length ?? 0))[0]?.source?.clip;
  const urls = { copy: '/api/say?hello', real: `/api/clips/${clip}` };
  const now = live ? (real.on === urls.copy ? 'copy' : real.on ? 'real' : null) : playing;
  const hear = (which: 'copy' | 'real') => (live ? real.toggle(urls[which]) : setPlaying(playing === which ? null : which));
  const bar = <AppBar title="Her voice" parent="/mummy" />;
  const calls = recipes.flatMap((r) => r.facts).filter((f) => f.source?.kind === 'call' && f.quote);
  const clips = calls.filter((f) => canPlay(mom, f.source)).length;
  const deleted = calls.some((f) => f.source?.deleted);

  if (!mom || !clips)
    return (
      <Screen low top={bar}>
        <Empty title={deleted ? 'Her voice is deleted' : 'No recordings yet'} action={<Button href="/new/call">Ask for a recipe</Button>}>{deleted ? 'Her recipes are still here, as text. A new call can start again if she agrees.' : 'Her voice comes from her first call.'}</Empty>
      </Screen>
    );

  const remove = (
    <>
      <List><Row title="Delete her voice" danger onClick={() => sheet.open('delete')} /></List>
      {sheet.name && (
        <Sheet title="Delete her voice?" onClose={() => sheet.close()}>
          <p className="type-body">This removes her copied voice and {clips} {clips === 1 ? 'recording' : 'recordings'} for good. Her recipes stay, as text.</p>
          <Button variant="danger" icon="trash" block onClick={() => sheet.close(() => deleteVoice())}>Delete her voice</Button>
          <Button variant="secondary" block onClick={() => sheet.close()}>Keep it</Button>
        </Sheet>
      )}
    </>
  );

  if (!mom.consent.voice)
    return (
      <Screen top={bar} bottom={<Button block href="/mummy/permission">Her permission</Button>}>
        <h1 className="type-title">Has she agreed to a copy of her voice?</h1>
        <p className="type-body">Until then, Cook Mode plays her real recordings, and the app voice reads the rest.</p>
        {remove}
      </Screen>
    );

  const using = mom.voice === 'ready';
  return (
    <Screen top={bar} bottom={!using && <Button block onClick={() => { setMom({ voice: 'ready' }); toast(`Cook Mode now sounds like ${name}`); }}>Use this voice</Button>}>
      <h1 className="type-title">{using ? `Cook Mode sounds like ${name}` : 'Does this sound like her?'}</h1>
      <p className="type-body">Made from her calls. Her real recordings are always played first.</p>
      <Wave active={!!now} label={`${name} is speaking`} />
      <List>
        <Row icon={now === 'copy' ? 'pause' : 'play'} title="Hear the copied voice" onClick={() => hear('copy')} />
        <Row icon={now === 'real' ? 'pause' : 'quote'} title="Hear her real voice" onClick={() => hear('real')} />
      </List>
      {using && <Button variant="quiet" onClick={() => setMom({ voice: 'none' })}>Stop using it</Button>}
      {remove}
    </Screen>
  );
}
