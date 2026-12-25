'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import NotFound from '@/app/not-found';
import { toast } from '@/components/shell';
import { LiveCall } from '@/components/live-call';
import { AppBar, Button, CallStatus, Katori, Said, Screen } from '@/components/ui';
import { share } from '@/lib/hooks';
import { applyAnswers, slug, things, toAsk } from '@/lib/recipe';
import { captureLines, capturedRecipe, fillLines } from '@/lib/sample';
import { addRecipe, getState, setRecipe, update, useApp } from '@/lib/store';
import type { CallMode, Line } from '@/lib/types';

type Phase = 'ringing' | 'live' | 'missed' | 'ended';

/** mode=capture&dish=… · mode=fill[&recipe=…] · mode=live&recipe=…&fact=…&step=… */
function Call() {
  const q = useSearchParams();
  const router = useRouter();
  const { mom, preview } = useApp();
  const name = mom?.name ?? 'Mummy';
  const mode = (q.get('mode') ?? 'fill') as CallMode;
  const dish = q.get('dish') ?? '';
  const recipeId = q.get('recipe');
  const factId = q.get('fact');

  // Fixed when the call starts, so saving answers does not change the conversation.
  const plan = useMemo(() => {
    const recipes = getState().recipes.filter((r) => !recipeId || r.id === recipeId);
    const asks = recipes.flatMap((r) => (factId ? r.facts.filter((f) => f.id === factId) : toAsk(r)).map((f) => ({ recipe: r.id, name: r.name, fact: { ...f, id: `${r.id}/${f.id}` } })));
    const lines: Line[] = mode === 'capture' ? captureLines(dish) : fillLines(asks.slice(0, 6).map((a) => a.fact), mode === 'live');
    return { asks: asks.slice(0, 6), lines, title: mode === 'capture' ? dish : recipes.length === 1 ? recipes[0].name : 'Your recipes' };
  }, [mode, dish, recipeId, factId]);

  const [phase, setPhase] = useState<Phase>('ringing');
  const [shown, setShown] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ title: string; note: string; href: string; action: string } | null>(null);
  const finished = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const line = plan.lines[shown - 1];

  const finish = (heard: number) => {
    if (finished.current) return;
    finished.current = true;
    // The promised callback has now happened.
    update((s) => ({ ...s, callbacks: s.callbacks.filter((c) => c.recipe !== plan.title) }));
    const answered = plan.lines.slice(0, heard).flatMap((l) => l.fact ?? []);
    if (mode === 'capture') {
      if (heard < plan.lines.length) {
        setResult({ title: 'Call ended early', note: `We didn’t get enough to write down ${dish}.`, href: '/new/call', action: 'Try again' });
      } else {
        const r = capturedRecipe(slug(dish, getState().recipes.map((x) => x.id)), dish);
        addRecipe(r);
        setResult({ title: `${dish} is written down`, note: `${things(toAsk(r).length)} left to ask next time.`, href: `/recipes/${r.id}`, action: 'See the recipe' });
      }
    } else {
      for (const id of new Set(plan.asks.map((a) => a.recipe))) {
        const mine = answered.filter((x) => x.startsWith(`${id}/`)).map((x) => x.slice(id.length + 1));
        if (mine.length) setRecipe(id, (r) => applyAnswers(r, mine, mode === 'live' ? 'Just now' : 'Today'));
      }
      if (mode === 'live') return router.replace(`/recipes/${recipeId}/cook?step=${q.get('step') ?? 1}${answered.length ? `&answer=${factId}` : ''}`);
      const all = answered.length === plan.asks.length;
      setResult({
        title: all ? (answered.length === 1 ? 'She answered' : `${name} answered all ${answered.length}`) : `${answered.length} of ${plan.asks.length} answered`,
        note: all ? 'Saved with her words and the moment she said them.' : 'The rest are saved for next time.',
        href: recipeId ? `/recipes/${recipeId}${answered.length ? `/ask?got=${answered.map((x) => x.slice(recipeId.length + 1)).join(',')}` : ''}` : '/recipes',
        action: recipeId && answered.length ? 'Hear her answers' : 'See the recipes',
      });
    }
    setPhase('ended');
  };

  useEffect(() => {
    if (phase !== 'ringing') return;
    const t = setTimeout(() => setPhase(preview.noAnswer ? 'missed' : 'live'), 2600);
    return () => clearTimeout(t);
  }, [phase, preview.noAnswer]);

  useEffect(() => {
    if (phase !== 'live') return;
    const last = plan.lines[shown - 1];
    const t = setTimeout(() => (shown < plan.lines.length ? setShown(shown + 1) : finish(shown)), last ? 1100 + last.text.length * 32 : 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, shown]);

  useEffect(() => {
    if (phase !== 'live') return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (shown > 2) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [shown]);

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const leave = () => (mode === 'live' ? router.replace(`/recipes/${recipeId}/cook?step=${q.get('step') ?? 1}`) : router.back());

  if (phase === 'ended' && result)
    return (
      <Screen tone="stage" low bottom={<><Button size="cook" block replace href={result.href}>{result.action}</Button>{result.href !== '/recipes' && <Button variant="quiet" block replace href="/recipes">Back to recipes</Button>}</>}>
        <div className="as-low"><Katori done={mode === 'capture' ? 5 : 1} total={mode === 'capture' ? 6 : 1} size={96} /></div>
        <h1 className="type-display">{result.title}</h1>
        <p className="type-heading as-muted">{result.note}</p>
      </Screen>
    );

  if (phase === 'missed')
    return (
      <Screen
        tone="stage"
        low
        top={<AppBar title={plan.title} close onBack={leave} />}
        bottom={
          <>
            <Button size="cook" icon="clock" block onClick={() => { update((s) => ({ ...s, callbacks: [...s.callbacks.filter((c) => c.recipe !== plan.title), { recipe: plan.title, when: 'Today at 7 pm' }] })); toast('We’ll try at 7 pm'); router.replace(mode === 'live' ? `/recipes/${recipeId}/cook?step=${q.get('step') ?? 1}` : '/recipes'); }}>Try at 7 pm</Button>
            <Button variant="secondary" block onClick={async () => toast(await share(`${plan.title} on Andaaz Se`, `/m/${recipeId ?? slug(plan.title, [])}`))}>Send her a link</Button>
          </>
        }
      >
        <CallStatus name={name} status="No answer" speaking={false} />
      </Screen>
    );

  return (
    <Screen
      tone="stage"
      low={phase === 'ringing'}
      top={<AppBar title={shown > 2 ? `${name}, ${time}` : plan.title} close onBack={leave} />}
      bottom={<Button variant="danger" size="cook" icon="phone-end" block onClick={() => (phase === 'ringing' ? leave() : finish(shown))}>End call</Button>}
    >
      <CallStatus name={name} status={phase === 'ringing' ? 'Ringing…' : `On the call, ${time}`} speaking={phase === 'live' && line?.who === 'mom'} />
      {phase === 'live' && (
        <div className="as-stack" role="log" aria-label="What is being said">
          {plan.lines.slice(0, shown).map((l, i) => <Said key={i} mom={l.who === 'mom'} name={name}>{l.text}</Said>)}
          <div ref={end} className="as-scroll-end" />
        </div>
      )}
    </Screen>
  );
}

function Either() {
  const q = useSearchParams();
  const { live } = useApp();
  const id = q.get('id');
  if (!live) return <Call />;
  return id ? <LiveCall id={id} step={q.get('step') ?? '1'} fact={q.get('fact')} /> : <NotFound />;
}

export default function CallPage() {
  return <Suspense><Either /></Suspense>;
}
