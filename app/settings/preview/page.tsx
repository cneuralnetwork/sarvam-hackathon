'use client';
import { useRouter } from 'next/navigation';
import { AppBar, ConsentRow, List, Row, Screen } from '@/components/ui';
import { loadSamples, setPreview, setSettings, startOver, useApp } from '@/lib/store';
import type { Preview } from '@/lib/types';

const STATES: [keyof Preview, string, string][] = [
  ['noAnswer', 'She doesn’t pick up', 'Every call ends with no answer.'],
  ['lateNight', 'It’s late at night', 'Calls are offered for tomorrow instead.'],
  ['blurry', 'Blurry photo', 'The last scanned page can’t be read.'],
  ['micBlocked', 'Microphone blocked', 'Cook Mode falls back to buttons.'],
  ['offline', 'Offline', 'Calls stop, saved recipes still work.'],
];

/** For demos and design checks. Remove once the backend can cause these for real. */
export default function PreviewStates() {
  const router = useRouter();
  const { preview } = useApp();
  return (
    <Screen top={<AppBar title="Preview states" parent="/settings" />}>
      <h1 className="type-title">Show what goes wrong</h1>
      <List>{STATES.map(([k, title, text]) => <ConsentRow key={k} title={title} on={preview[k]} onChange={(on) => setPreview({ [k]: on })}>{text}</ConsentRow>)}</List>
      <List>
        <Row title="Ask about the microphone again" onClick={() => { setSettings({ mic: null }); router.push('/recipes'); }} />
        <Row title="Reset the sample recipes" onClick={() => { loadSamples(); router.push('/recipes'); }} />
        <Row title="Open Mom’s link" href="/m/kadhi" />
        <Row title="Open Mom’s permission link" href="/m/permission" />
        <Row title="Start from the first screen" onClick={() => { startOver(); router.replace('/'); }} />
      </List>
    </Screen>
  );
}
