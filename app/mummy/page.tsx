'use client';
import { Button, ChipGroup, Empty, List, Row, Screen, Section, Sheet, TabBar, UnitRow, useSheet } from '@/components/ui';
import { setMom, useApp } from '@/lib/store';

const HOURS = ['11 am to 1 pm', '5 to 8 pm', '8 to 9 pm'] as const;

export default function Mummy() {
  const { mom } = useApp();
  const sheet = useSheet<'hours'>();
  const tabs = <TabBar active="mummy" momName={mom?.name} />;
  if (!mom)
    return (
      <Screen low flush bottom={tabs}>
        <Empty title="Add her first" action={<Button href="/mummy/new">Add Mummy</Button>}>Her measures, her hours and her permission live here.</Empty>
        <Button variant="quiet" href="/settings">Settings</Button>
      </Screen>
    );
  const agreed = [mom.consent.call && 'Calls', mom.consent.record && 'recording', mom.consent.voice && 'voice'].filter(Boolean).join(', ');
  return (
    <Screen flush bottom={tabs}>
      <h1 className="type-display as-page-title">{mom.name}</h1>
      <Section title="Her measures"><List>{mom.units.map((u) => <UnitRow key={u.id} {...u} />)}</List></Section>
      <List>
        <Row title="When to call" detail={mom.hours} onClick={() => sheet.open('hours')} />
        <Row title="Her permission" detail={agreed ? agreed[0].toUpperCase() + agreed.slice(1) : 'Not given'} href="/mummy/permission" />
        <Row title="Her voice" detail={{ none: 'Not copied', ready: 'Copied' }[mom.voice]} href="/mummy/voice" />
        <Row title="Her details" href="/mummy/new" />
        <Row title="Settings" href="/settings" />
      </List>
      {sheet.name && (
        <Sheet title="When is she free?" onClose={() => sheet.close()}>
          <p className="type-body">We never call outside these hours.</p>
          <ChipGroup label="Hours" options={HOURS} value={HOURS.find((h) => h === mom.hours)} onChange={(hours) => { setMom({ hours }); sheet.close(); }} />
        </Sheet>
      )}
    </Screen>
  );
}
