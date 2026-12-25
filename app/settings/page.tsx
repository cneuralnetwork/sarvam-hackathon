'use client';
import { useRouter } from 'next/navigation';
import { toast } from '@/components/shell';
import { AppBar, Button, ChipGroup, List, Row, Screen, Sheet, Switch, useSheet } from '@/components/ui';
import { share } from '@/lib/hooks';
import { setSettings, startOver, useApp } from '@/lib/store';

const THEMES = { system: 'Same as phone', dark: 'Night', light: 'Day' } as const;

export default function Settings() {
  const router = useRouter();
  const { settings } = useApp();
  const sheet = useSheet<'theme' | 'privacy' | 'delete'>();
  return (
    <Screen top={<AppBar title="Settings" parent="/mummy" />}>
      <List>
        <Row title="Look" detail={THEMES[settings.theme]} onClick={() => sheet.open('theme')} />
        <Row title="Read steps aloud" end={<Switch label="Read steps aloud" on={settings.readAloud} onChange={(readAloud) => setSettings({ readAloud })} />} />
        <Row title="Keep screen awake" end={<Switch label="Keep screen awake" on={settings.awake} onChange={(awake) => setSettings({ awake })} />} />
        <Row title="Cook by voice" end={<Switch label="Cook by voice" on={settings.mic === 'on'} onChange={(on) => setSettings({ mic: on ? 'on' : 'off' })} />} />
      </List>
      <List>
        <Row title="Share with family" onClick={async () => toast(await share('Andaaz Se', '/'))} />
        <Row title="Privacy" onClick={() => sheet.open('privacy')} />
        <Row title="Preview states" href="/settings/preview" />
      </List>
      <List><Row title="Delete my account" danger onClick={() => sheet.open('delete')} /></List>
      {sheet.name === 'theme' && (
        <Sheet title="Look" onClose={() => sheet.close()}>
          <ChipGroup label="Look" options={Object.values(THEMES)} value={THEMES[settings.theme]} onChange={(v) => { setSettings({ theme: (Object.keys(THEMES) as (keyof typeof THEMES)[]).find((k) => THEMES[k] === v)! }); sheet.close(); }} />
          <p className="type-caption as-muted">Calls and Cook Mode are always black.</p>
        </Sheet>
      )}
      {sheet.name === 'privacy' && (
        <Sheet title="Privacy" onClose={() => sheet.close()}>
          <p className="type-body">In this preview, everything stays in this browser. Nothing is sent anywhere, and nobody is called.</p>
          <Button variant="secondary" block onClick={() => sheet.close()}>OK</Button>
        </Sheet>
      )}
      {sheet.name === 'delete' && (
        <Sheet title="Delete everything?" onClose={() => sheet.close()}>
          <p className="type-body">This removes your recipes, her answers and your notes for good.</p>
          <Button variant="danger" icon="trash" block onClick={() => sheet.close(() => { startOver(); router.replace('/'); })}>Delete my account</Button>
          <Button variant="secondary" block onClick={() => sheet.close()}>Keep it</Button>
        </Sheet>
      )}
    </Screen>
  );
}
