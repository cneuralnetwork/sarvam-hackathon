'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useCallGate } from '@/components/call-gate';
import { AppBar, Banner, Button, Empty, List, MomQuote, QuestionCard, Screen, Section } from '@/components/ui';
import { things, toAsk } from '@/lib/recipe';
import { setRecipe } from '@/lib/store';
import { useRecipe } from '@/lib/use-recipe';

/** Before a call: what we will ask. After it (`?got=…`): what she said. */
function Ask() {
  const { recipe, name, path, plays } = useRecipe();
  const got = useSearchParams().get('got')?.split(',') ?? [];
  const gate = useCallGate();
  const asks = toAsk(recipe);
  const answers = recipe.facts.filter((f) => got.includes(f.id));

  if (answers.length)
    return (
      <Screen top={<AppBar title={recipe.name} parent={path} />} bottom={<Button block replace href={path}>See the recipe</Button>}>
        <Banner tone="ok" title={asks.length ? `${name} answered ${answers.length}` : answers.length === 1 ? `${name} answered` : `${name} answered all ${answers.length}`}>
          {asks.length ? `${things(asks.length)} left for next time.` : 'Everything is saved in the recipe.'}
        </Banner>
        <div className="as-stack as-stack--wide">
          {answers.map((f) => (
            <Section key={f.id} title={f.question}>
              <MomQuote source={f.source?.label ?? ''} who={name} playable={plays(f.source)} clip={f.source?.clip}>{f.quote ?? ''}</MomQuote>
            </Section>
          ))}
        </div>
      </Screen>
    );

  if (!asks.length)
    return (
      <Screen low top={<AppBar title={recipe.name} parent={path} />}>
        <Empty title="Nothing to ask" action={<Button replace href={path}>See the recipe</Button>}>There are no questions waiting for {name}.</Empty>
      </Screen>
    );

  return (
    <Screen top={<AppBar title={recipe.name} parent={path} />} bottom={<Button icon="phone" block disabled={gate.busy} onClick={() => gate.call(`/call?mode=fill&recipe=${encodeURIComponent(recipe.id)}`, recipe.name)}>Call {name}</Button>}>
      <h1 className="type-caption as-muted">{things(asks.length)} to ask her</h1>
      <List>
        {asks.map((f) => (
          <QuestionCard key={f.id} status={f.status} why={f.why} onRemove={() => setRecipe(recipe.id, (r) => ({ ...r, facts: r.facts.map((x) => (x.id === f.id ? { ...x, dismissed: true } : x)) }))}>{f.question}</QuestionCard>
        ))}
      </List>
      {gate.sheet}
    </Screen>
  );
}

export default function AskPage() {
  return <Suspense><Ask /></Suspense>;
}
