'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from '@/components/shell';
import { AppBar, Button, FactRow, IconButton, Katori, List, MomQuote, Row, Screen, Section, Sheet, StatusTag, Stepper, useSheet } from '@/components/ui';
import { share } from '@/lib/hooks';
import { known, scaleOf, things, toAsk, valueOf } from '@/lib/recipe';
import { removeRecipe, setRecipe } from '@/lib/store';
import type { Fact } from '@/lib/types';
import { useRecipe } from '@/lib/use-recipe';

export default function RecipePage() {
  const router = useRouter();
  const { recipe, name, path, plays } = useRecipe();
  const sheet = useSheet<'fact' | 'more' | 'delete'>();
  const [factId, setFactId] = useState<string>();
  const [gone, setGone] = useState(false);
  if (gone) return null;

  const scale = scaleOf(recipe);
  const asks = toAsk(recipe);
  const fact = recipe.facts.find((f) => f.id === factId);
  const rows = (group: Fact['group']) =>
    recipe.facts.filter((f) => f.group === group).map((f) => (
      <FactRow key={f.id} status={f.status} name={f.name} value={valueOf(f, scale)} source={f.source?.label} momName={name} onClick={() => { setFactId(f.id); sheet.open('fact'); }} />
    ));

  return (
    <Screen
      top={<AppBar parent="/recipes" action={<IconButton icon="more" label="More" onClick={() => sheet.open('more')} />} />}
      bottom={
        asks.length ? (
          <>
            <Button icon="phone" block href={`${path}/ask`}>Ask {name} {things(asks.length)}</Button>
            <Button variant="quiet" block href={`${path}/cook`}>Cook anyway</Button>
          </>
        ) : (
          <Button block href={`${path}/cook`}>Start cooking</Button>
        )
      }
    >
      <div className="as-between">
        <h1 className="type-display">{recipe.name}</h1>
        <Katori done={known(recipe)} total={recipe.facts.length} size={44} />
      </div>
      <div className="as-between">
        <div>
          <div className="type-label">People</div>
          {recipe.servingsGuess ? <div className="type-caption as-muted">She hasn’t said how many. We’re using {recipe.servings}</div> : scale !== 1 && <div className="type-caption as-muted">She told us for {recipe.servings}</div>}
        </div>
        <Stepper label="People" value={recipe.cookFor ?? recipe.servings} onChange={(n) => setRecipe(recipe.id, (r) => ({ ...r, cookFor: n }))} />
      </div>
      <Section title="Ingredients"><List>{rows('ingredient')}</List></Section>
      <Section title="How she knows"><List>{rows('method')}</List></Section>
      <Section title="Steps">
        <ol className="as-method">
          {recipe.steps.map((s, i) => (
            <li key={i}>
              <span className="type-label as-muted">{i + 1}</span>
              <div>
                <div className="type-body">{s.text}</div>
                <div className="type-caption as-muted">{s.en}</div>
              </div>
            </li>
          ))}
        </ol>
      </Section>
      {recipe.tip && <MomQuote source={recipe.tip.source.label} who={name} playable={plays(recipe.tip.source)} clip={recipe.tip.source.clip}>{recipe.tip.quote}</MomQuote>}
      {recipe.note && (
        <Section title={`Your note, not ${name}’s`}>
          <p className="type-body">{recipe.note}</p>
        </Section>
      )}

      {sheet.name === 'fact' && fact && (
        <Sheet title={fact.name} onClose={() => sheet.close()}>
          {fact.status !== 'missing' && <div className="type-heading">{valueOf(fact, scale)}</div>}
          {fact.qty !== undefined && scale !== 1 && <p className="type-caption as-muted">For {recipe.cookFor} people. She said {valueOf(fact)} for {recipe.servings}.</p>}
          {fact.status !== 'confirmed' && <StatusTag status={fact.status}>{fact.why ?? 'She left this to your judgement.'}</StatusTag>}
          {fact.quote && fact.source && (fact.source.kind === 'call'
            ? <MomQuote source={fact.source.label} who={name} playable={plays(fact.source)} clip={fact.source.clip}>{fact.quote}</MomQuote>
            : <Section title={fact.source.label}><p className="type-body">Written as “{fact.quote}”</p></Section>)}
          {fact.status === 'confirmed'
            ? <Button variant="secondary" block onClick={() => sheet.close()}>Close</Button>
            : <Button icon="phone" block onClick={() => { setRecipe(recipe.id, (r) => ({ ...r, facts: r.facts.map((f) => (f.id === fact.id ? { ...f, dismissed: false } : f)) })); sheet.go(`${path}/ask`); }}>Ask {name}</Button>}
        </Sheet>
      )}
      {sheet.name === 'more' && (
        <Sheet title={recipe.name} onClose={() => sheet.close()}>
          <List>
            <Row icon="share" title="Share with family" onClick={async () => toast(await share(recipe.name, path))} />
            <Row icon="trash" title="Delete recipe" danger onClick={() => sheet.open('delete')} />
          </List>
        </Sheet>
      )}
      {sheet.name === 'delete' && (
        <Sheet title={`Delete ${recipe.name}?`} onClose={() => sheet.close()}>
          <p className="type-body">This removes the recipe, {name}’s answers and your note for good.</p>
          <Button variant="danger" icon="trash" block onClick={() => { setGone(true); removeRecipe(recipe.id); router.replace('/recipes'); }}>Delete recipe</Button>
          <Button variant="secondary" block onClick={() => sheet.close()}>Keep it</Button>
        </Sheet>
      )}
    </Screen>
  );
}
