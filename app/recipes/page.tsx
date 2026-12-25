'use client';
import { useCallGate } from '@/components/call-gate';
import { Banner, Button, Empty, List, RecipeCard, Screen, TabBar } from '@/components/ui';
import { useOffline } from '@/lib/hooks';
import { known, things, toAsk } from '@/lib/recipe';
import { useApp } from '@/lib/store';

export default function Recipes() {
  const { recipes, mom, callbacks, live } = useApp();
  const gate = useCallGate();
  const offline = useOffline();
  const name = mom?.name ?? 'Mummy';
  const tabs = <TabBar active="recipes" momName={mom?.name} />;
  if (!recipes.length)
    return (
      <Screen low flush bottom={tabs}>
        <Empty title="Nothing here yet" action={<Button href={mom ? '/new' : '/mummy/new'}>Add the first one</Button>}>Start with the dish you miss most.</Empty>
      </Screen>
    );
  // Recipes with something to ask come first.
  const sorted = [...recipes].sort((a, b) => toAsk(b).length - toAsk(a).length);
  const waiting = sorted.filter((r) => toAsk(r).length);
  const total = waiting.reduce((n, r) => n + toAsk(r).length, 0);
  return (
    <Screen flush bottom={tabs}>
      <h1 className="type-display as-page-title">{name}’s recipes</h1>
      {offline && <Banner tone="offline" title="You’re offline">Saved recipes still work. Calls need internet.</Banner>}
      {callbacks.map((c) => <Banner key={c.recipe} title={`Calling about ${c.recipe}`}>{c.when}</Banner>)}
      <List>
        {sorted.map((r) => <RecipeCard key={r.id} href={`/recipes/${r.id}`} name={r.name} done={known(r)} total={r.facts.length} meta={toAsk(r).length ? `${things(toAsk(r).length)} to ask` : 'Ready to cook'} />)}
      </List>
      {total > 0 && !offline && <Button variant="secondary" icon="phone" block disabled={gate.busy} {...(waiting.length > 1 && live ? { onClick: () => gate.call('/call?mode=fill', 'Your recipes') } : { href: waiting.length === 1 ? `/recipes/${waiting[0].id}/ask` : '/call?mode=fill' })}>Ask {name} {things(live ? Math.min(total, 6) : total)}</Button>}
      {gate.sheet}
    </Screen>
  );
}
