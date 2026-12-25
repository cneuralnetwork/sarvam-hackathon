'use client';
import { List, ModeCard, Screen, TabBar } from '@/components/ui';
import { useApp } from '@/lib/store';

export default function NewRecipe() {
  const { mom } = useApp();
  return (
    <Screen flush bottom={<TabBar active="new" momName={mom?.name} />}>
      <h1 className="type-caption as-muted as-page-title">New recipe</h1>
      <List>
        <ModeCard icon="phone" title={`Ask ${mom?.name ?? 'Mummy'}`} href={mom ? '/new/call' : '/mummy/new'}>She tells it her way. We ask how much.</ModeCard>
        <ModeCard icon="camera" title="Scan her notebook" href={mom ? '/new/scan' : '/mummy/new'}>We ask her only what’s missing.</ModeCard>
      </List>
    </Screen>
  );
}
