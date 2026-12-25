'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { play } from '@/lib/audio';
import { useMic } from '@/lib/mic';
import { useCallGate } from '@/components/call-gate';
import { TimerBar, toast } from '@/components/shell';
import { Answer, AppBar, Banner, Button, Empty, Icon, IconButton, List, Row, Screen, Sheet, StepDots, TextField, VoiceBar, useSheet, type VoiceState } from '@/components/ui';
import { startTimer, unlockSound, useOffline, useWakeLock } from '@/lib/hooks';
import { findFact, scaleOf, valueOf } from '@/lib/recipe';
import { saved, setRecipe, setSettings, useApp } from '@/lib/store';
import type { Fact } from '@/lib/types';
import { useRecipe } from '@/lib/use-recipe';

function Cook() {
  const router = useRouter();
  const q = useSearchParams();
  const { recipe, name, path, plays } = useRecipe();
  const { settings, preview, mom, timer, live } = useApp();
  const offline = useOffline();
  const gate = useCallGate();
  const sheet = useSheet<'ask' | 'leave'>();
  const total = recipe.steps.length;
  const n = Math.min(total, Math.max(1, Number(q.get('step')) || 1));
  const step = recipe.steps[n - 1];

  const [question, setQuestion] = useState('');
  const [text, setText] = useState('');
  const [factId, setFactId] = useState(q.get('answer'));
  const [fresh, setFresh] = useState(!!q.get('answer'));
  const [voice, setVoice] = useState<VoiceState>('listening');
  const [said, setSaid] = useState(0);
  useWakeLock(settings.awake);

  const fact = recipe.facts.find((f) => f.id === factId);
  const knows = (f?: Fact) => !!f && (f.status === 'confirmed' || (!!f.quote && f.source?.kind === 'call'));
  const asked = question || fact?.question || '';
  const answering = !!asked;
  const unknown = answering && !knows(fact);
  const scale = scaleOf(recipe);
  // Her recording says the amount for her own number of people. For more or fewer, the new amount is read out instead.
  const own = answering && plays(fact?.source) && (fact?.qty === undefined || scale === 1);
  const people = recipe.cookFor ?? recipe.servings;

  // She speaks each new step or answer, then we listen.
  useEffect(() => {
    if (settings.mic === null || unknown) return;
    if (!settings.readAloud && !answering) return setVoice('listening');
    setVoice('speaking');
    if (live) {
      let stop = () => {};
      let gone = false;
      void saved().then(() => {
        if (gone) return;
        const q = new URLSearchParams({ recipe: recipe.id, ...(answering ? { fact: fact!.id } : { step: String(n) }) });
        stop = play(own && fact?.source?.clip ? `/api/clips/${fact.source.clip}` : `/api/say?${q}`, (problem) => {
          setVoice('listening');
          if (problem && !offline) toast(problem);
        });
      });
      return () => {
        gone = true;
        stop();
      };
    }
    const t = setTimeout(() => setVoice('listening'), 3200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, asked, factId, said, unknown, answering, settings.mic, settings.readAloud]);

  const forget = () => { setQuestion(''); setFactId(null); setFresh(false); };
  const clear = () => {
    forget();
    if (q.get('answer')) router.replace(`${path}/cook?step=${n}`, { scroll: false });
  };
  const goTo = (s: number) => {
    forget();
    router.replace(s > total ? `${path}/done` : `${path}/cook?step=${s}`, { scroll: false });
  };
  /** The server decides what was meant and which of her facts it is about. It never makes up an answer. */
  const hear = async (what: Blob | string) => {
    setVoice('thinking');
    try {
      const h = await api(`/api/hear?${new URLSearchParams({ recipe: recipe.id, step: String(n) })}`, typeof what === 'string' ? { json: { text: what } } : { body: what });
      setVoice('listening');
      if (h.intent === 'next') return goTo(n + 1);
      if (h.intent === 'back') return goTo(Math.max(1, n - 1));
      if (h.intent === 'repeat') return setSaid((x) => x + 1);
      if (h.intent === 'timer') return step.minutes ? startTimer(step.text, step.minutes) : toast('She gave no time for this step');
      if (h.intent === 'ignore' && typeof what !== 'string') return;
      setFresh(false);
      setQuestion(h.said);
      setFactId(h.fact);
      setSaid((x) => x + 1);
    } catch (e) {
      setVoice('listening');
      toast((e as Error).message);
    }
  };
  const micBlocked = useMic(!!live && settings.mic === 'on' && !offline, voice === 'listening' && !unknown && !sheet.name, hear);
  const ask = (words: string) => {
    const w = words.trim();
    if (!w) return;
    // The spoken commands work here too.
    const command = w.toLowerCase();
    sheet.close(() => {
      setText('');
      if (/^(next|aage|agla)\b/.test(command)) return goTo(n + 1);
      if (/^(back|pichla|peeche)\b/.test(command)) return goTo(Math.max(1, n - 1));
      if (/^(repeat|phir se|dobara)\b/.test(command)) return setSaid((x) => x + 1);
      if (/timer/.test(command) && step.minutes) return startTimer(step.text, step.minutes);
      // One of her own questions, tapped or typed in full, needs no guessing.
      const f = live ? recipe.facts.find((x) => x.question === w) : findFact(recipe, w);
      if (live && !f) return void hear(w);
      setFresh(false);
      setQuestion(w);
      setFactId(f?.id ?? null);
    });
  };
  const callHer = () => {
    let id = fact?.id;
    if (!id) {
      // A question the recipe never had. Keep it, so the answer has somewhere to go.
      id = `q-${recipe.facts.length + 1}`;
      const added: Fact = { id, name: question, group: 'method', status: 'missing', question, why: 'You asked this while cooking.', keywords: question.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter((w) => w.length > 3) };
      setRecipe(recipe.id, (r) => ({ ...r, facts: [...r.facts, added] }));
      setFactId(id);
    }
    gate.call(`/call?mode=live&recipe=${encodeURIComponent(recipe.id)}&fact=${id}&step=${n}`, recipe.name);
  };

  if (!step)
    return (
      <Screen low top={<AppBar title={recipe.name} close parent={path} />}>
        <Empty title="No steps yet" action={<Button href={`${path}`}>See the recipe</Button>}>{name} told us what goes in, but not how to cook it.</Empty>
      </Screen>
    );

  if (settings.mic === null)
    return (
      <Screen
        tone="stage"
        low
        top={<AppBar title={recipe.name} close parent={path} />}
        bottom={
          <>
            <Button block onClick={() => { unlockSound(); setSettings({ mic: 'on' }); }}>Use my voice</Button>
            <Button variant="quiet" block onClick={() => { unlockSound(); setSettings({ mic: 'off' }); }}>Use buttons instead</Button>
          </>
        }
      >
        <Icon name="mic" size={40} />
        <h1 className="type-display">Cook without touching the phone</h1>
        <p className="type-body as-muted">Say “next”, “repeat” or “kitna namak?” We listen only while you cook.{live ? '' : ' Preview: the microphone stays off for now.'}</p>
      </Screen>
    );

  if (unknown)
    return (
      <Screen
        tone="stage"
        low
        top={<AppBar title={`Step ${n} of ${total}`} close onBack={clear} />}
        bottom={<><Button size="cook" icon="phone" block onClick={callHer}>Call {name}</Button><Button variant="quiet" block onClick={clear}>Skip for now</Button></>}
      >
        <div className="type-heading as-muted">{asked}</div>
        <h1 className="type-display">Yeh toh poochna padega</h1>
        <p className="type-body as-muted">{fact && fact.status !== 'missing' && fact.why ? fact.why : `${name} never told us this.`} We won’t guess.</p>
        {gate.sheet}
      </Screen>
    );

  const blocked = settings.mic === 'on' && (live ? micBlocked : preview.micBlocked);
  const quiet = settings.mic === 'off' || blocked;
  const speaker = own || mom?.voice === 'ready' ? name : 'Andaaz Se';
  const missing = recipe.facts.find((f) => f.group === 'ingredient' && !knows(f) && f.keywords.some((k) => step.text.toLowerCase().split(/[\s,]+/).includes(k)));
  const hint = voice === 'thinking' ? 'One moment' : voice === 'speaking' ? (own ? 'Her own recording' : mom?.voice === 'ready' ? 'Her copied voice' : 'App voice') : quiet ? 'Tap to type a question' : 'Say “next” or ask anything';

  return (
    <Screen
      tone="stage"
      top={<AppBar title={`Step ${n} of ${total}`} close onBack={() => sheet.open('leave')} />}
      bottom={
        <VoiceBar
          state={voice === 'thinking' ? 'thinking' : voice === 'speaking' && (settings.readAloud || own) ? 'speaking' : quiet ? 'paused' : 'listening'}
          mom={own || mom?.voice === 'ready'}
          title={voice === 'thinking' ? 'Thinking' : voice === 'speaking' ? `${speaker} is speaking` : quiet ? 'Ask something' : 'Listening'}
          hint={hint}
          label="Ask a question"
          onClick={() => sheet.open('ask')}
        />
      }
    >
      <StepDots current={n} total={total} />
      {blocked && <Banner tone="error" title="Microphone is blocked">Tap the lock beside the web address, then allow it. Use the buttons for now.</Banner>}
      {answering && fact ? (
        <>
          <Answer question={asked} note={fresh ? `Just now, from ${name}` : fact.qty !== undefined ? `Her measure, ${recipe.servingsGuess ? 'as she told it' : `for ${people} people`}` : fact.source?.label}>{fact.status === 'confirmed' ? valueOf(fact, scaleOf(recipe)) : `“${fact.quote}”`}</Answer>
          {fresh && <Banner tone="ok" title={`Saved in ${recipe.name}`}>{fact.status === 'confirmed' ? 'Next time it answers without calling.' : 'She left it to your judgement. We won’t turn that into a number.'}</Banner>}
          <Button size="cook" variant="secondary" block onClick={clear}>Back to the step</Button>
        </>
      ) : (
        <>
          <div className="as-cook">
            <h1 className="type-cook">{step.text}</h1>
            <p className="type-heading as-muted">{step.en}</p>
            {step.cue && <p className="type-heading">{step.cue}<span className="type-body as-block as-muted">{step.cueEn}</span></p>}
          </div>
          {missing && <Button variant="secondary" icon="phone" block onClick={() => { setQuestion(missing.question); setFactId(missing.id); }}>{missing.question}</Button>}
          {step.minutes && !timer && <Button variant="secondary" size="cook" icon="timer" block onClick={() => startTimer(step.text, step.minutes!)}>Start {step.minutes} minutes</Button>}
          <div className="as-controls">
            {n > 1 && <IconButton icon="previous" label="Step back" size="cook" variant="outline" onClick={() => goTo(n - 1)} />}
            <IconButton icon="repeat" label="Say it again" size="cook" variant="outline" onClick={() => setSaid(said + 1)} />
            <Button size="cook" block onClick={() => goTo(n + 1)}>{n === total ? 'Finish' : 'Next step'}</Button>
          </div>
        </>
      )}
      <TimerBar />

      {sheet.name === 'ask' && (
        <Sheet title="Ask anything" onClose={() => sheet.close()}>
          <form className="as-sec" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <TextField label="Your question" placeholder="Kitna namak?" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" block disabled={!text.trim()}>Ask</Button>
          </form>
          <List>{recipe.facts.slice(0, 3).map((f) => <Row key={f.id} title={f.question} onClick={() => ask(f.question)} />)}</List>
        </Sheet>
      )}
      {sheet.name === 'leave' && (
        <Sheet title="Stop cooking?" onClose={() => sheet.close()}>
          <p className="type-body">You’re on step {n} of {total}.{timer ? ' Your timer is still running and won’t ring outside Cook Mode.' : ''}</p>
          <Button block onClick={() => sheet.close()}>Keep cooking</Button>
          <Button variant="secondary" block onClick={() => sheet.go(path)}>Stop</Button>
        </Sheet>
      )}
    </Screen>
  );
}

export default function CookPage() {
  return <Suspense><Cook /></Suspense>;
}
