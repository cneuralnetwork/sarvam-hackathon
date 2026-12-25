'use client';
/* A real call. The server runs it; this shows how it is going. */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { shareWithHer } from '@/lib/hooks';
import { nextSlot } from '@/lib/hours';
import { things } from '@/lib/recipe';
import { refresh, useApp } from '@/lib/store';
import { useTalk } from '@/lib/talk';
import type { CallMode, Line } from '@/lib/types';
import { toast } from './shell';
import { AppBar, Banner, Button, CallStatus, Katori, Loading, Said, Screen } from './ui';

type Call = {
  id: string; mode: CallMode; route: 'phone' | 'browser'; title: string; recipe: string | null; seconds: number; error: string | null; lines: Line[]; questions: { key: string; text: string }[];
  status: 'ringing' | 'live' | 'ended' | 'done' | 'missed' | 'failed' | 'empty' | 'cancelled'; result: { recipe: string | null; name: string; got: string[]; total: number; left: number } | null;
};
const OVER = ['done', 'missed', 'failed', 'empty', 'cancelled'];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const MIC_PROBLEM = { mic: 'The microphone is blocked. Tap the lock beside the web address, allow it, then try again.', 'no-mic': 'We can’t find a microphone on this phone.', line: 'The call didn’t connect. Check the internet and try again.' } as Record<string, string>;

export function LiveCall({ id: first, step, fact }: { id: string; step: string; fact: string | null }) {
  const router = useRouter();
  const { mom } = useApp();
  const name = mom?.name ?? 'Mummy';
  const [id, setId] = useState(first);
  const [call, setCall] = useState<Call>();
  const [problem, setProblem] = useState<string>();
  const [pokes, setPokes] = useState(0);
  const [tick, setTick] = useState(0);
  const used = useRef(false);
  const talk = useTalk((c) => void api(`/api/calls/${c}`, { json: { action: 'end' }, keepalive: true }).catch(() => {}).finally(() => setPokes((n) => n + 1)));

  const over = !!call && OVER.includes(call.status);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      let again = 2500;
      try {
        const c = await api<Call>(`/api/calls/${id}`);
        if (stop) return;
        setCall(c);
        setProblem(undefined);
        if (OVER.includes(c.status)) {
          await refresh();
          return;
        }
      } catch (e) {
        again = 5000;
        if (!stop) setProblem((e as Error).message);
      }
      if (!stop) timer = setTimeout(look, again);
    };
    void look();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [id, pokes]);

  const talking = talk.state === 'on' || call?.status === 'live';
  useEffect(() => {
    if (!talking || talk.state === 'over') return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [talking, talk.state]);

  const lines = talk.lines.length ? talk.lines : (call?.lines ?? []);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (lines.length > 2) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [lines.length]);

  const cook = (answered: boolean) => `/recipes/${encodeURIComponent(call?.recipe ?? '')}/cook?step=${step}${answered && fact ? `&answer=${encodeURIComponent(fact)}` : ''}`;
  const leave = () => (call?.mode === 'live' ? router.replace(cook(false)) : router.back());
  const answered = !!call?.result?.got.length;
  const back = call?.mode === 'live' && call.status === 'done' && answered;
  useEffect(() => {
    if (back) void refresh().then(() => router.replace(cook(true)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [back]);

  if (!call)
    return (
      <Screen tone="stage" low top={<AppBar close onBack={() => router.back()} />}>
        {problem ? <Banner tone="error">{problem}</Banner> : <Loading>Finding the call</Loading>}
      </Screen>
    );

  const target = { mode: call.mode, dish: call.mode === 'capture' ? call.title : undefined, recipe: call.recipe ?? undefined, fact: fact ?? undefined };
  const recipes = <Button variant="quiet" block replace href="/recipes">Back to recipes</Button>;
  const message = (title: string, note: string, actions: React.ReactNode) => (
    <Screen tone="stage" low bottom={<>{actions}{recipes}</>}>
      <h1 className="type-display">{title}</h1>
      <p className="type-heading as-muted">{note}</p>
    </Screen>
  );

  if (call.status === 'done' && !back) {
    const r = call.result!;
    if (call.mode === 'capture')
      return (
        <Screen tone="stage" low bottom={<><Button size="cook" block replace href={`/recipes/${encodeURIComponent(r.recipe!)}`}>See the recipe</Button>{recipes}</>}>
          <div className="as-low"><Katori done={1} total={1} size={96} /></div>
          <h1 className="type-display">{r.name} is written down</h1>
          <p className="type-heading as-muted">{r.left ? `${things(r.left)} left to ask next time.` : 'She told us everything.'}</p>
        </Screen>
      );
    if (!answered) return message('No answers this time', 'Your questions are saved for the next call.', call.mode === 'live' && <Button size="cook" block onClick={leave}>Back to cooking</Button>);
    const got = r.got.map((k) => k.slice(k.lastIndexOf('/') + 1)).join(',');
    return (
      <Screen tone="stage" low bottom={<><Button size="cook" block replace href={r.recipe ? `/recipes/${encodeURIComponent(r.recipe)}/ask?got=${encodeURIComponent(got)}` : '/recipes'}>{r.recipe ? 'Read her answers' : 'See the recipes'}</Button>{r.recipe && recipes}</>}>
        <div className="as-low"><Katori done={r.got.length} total={r.total} size={96} /></div>
        <h1 className="type-display">{r.left ? `${r.got.length} of ${r.total} answered` : r.total === 1 ? 'She answered' : `${name} answered all ${r.total}`}</h1>
        <p className="type-heading as-muted">{r.left ? 'The rest are saved for next time.' : 'Saved in her own words.'}</p>
      </Screen>
    );
  }
  if (call.status === 'empty') return message('Call ended early', call.mode === 'capture' ? `We didn’t get enough to write down ${call.title}.` : 'We didn’t hear any answers.', <Button size="cook" block onClick={leave}>{call.mode === 'live' ? 'Back to cooking' : 'Try again'}</Button>);
  if (call.status === 'cancelled') return message('That call is over', 'Nothing was saved.', <Button size="cook" block onClick={leave}>Go back</Button>);
  if (call.status === 'failed')
    return message('We couldn’t write it down', call.error ?? 'Something went wrong.', <Button size="cook" block onClick={() => void api(`/api/calls/${id}`, { json: { action: 'retry' } }).then(() => setPokes((n) => n + 1), (e) => toast(e.message))}>Try again</Button>);

  if (call.status === 'missed') {
    const slot = nextSlot(mom?.hours ?? '');
    return (
      <Screen
        tone="stage"
        low
        top={<AppBar title={call.title} close onBack={leave} />}
        bottom={
          <>
            <Button size="cook" icon="clock" block onClick={() => void api('/api/calls/later', { json: target }).then(async (l) => { toast(`We’ll call ${l.when.toLowerCase()}`); await refresh(); router.replace(call.mode === 'live' ? cook(false) : '/recipes'); }, (e) => toast(e.message))}>{slot.label}</Button>
            <Button variant="secondary" block onClick={async () => toast(await shareWithHer(`${call.title} on Andaaz Se`, target, ''))}>Send her a link</Button>
          </>
        }
      >
        <CallStatus name={name} status="No answer" speaking={false} />
      </Screen>
    );
  }

  if (call.status === 'ended' || talk.state === 'over' || (over && !call.result))
    return (
      <Screen tone="stage" low top={<AppBar title={call.title} close onBack={() => router.replace(call.mode === 'live' ? cook(false) : '/recipes')} />}>
        <Loading>Writing down what she said</Loading>
        <p className="type-body as-muted">This can take a minute or two. You can leave, it will finish by itself.</p>
      </Screen>
    );

  const log = (
    <div className="as-stack" role="log" aria-label="What is being said">
      {lines.map((l, i) => <Said key={i} mom={l.who === 'mom'} name={name}>{l.text}</Said>)}
      <div ref={end} className="as-scroll-end" />
    </div>
  );

  if (call.route === 'browser') {
    if (talk.state === 'ready' || talk.state === 'connecting') {
      const start = () =>
        void talk.start(async () => {
          let mine = id;
          // Each line works once, so a second try needs a new call.
          if (used.current || call.status !== 'ringing') setId((mine = (await api<Call>('/api/calls', { json: target })).id));
          used.current = true;
          return { call: mine, setup: await api(`/api/calls/${mine}`, { json: { action: 'setup' } }) };
        });
      return (
        <Screen tone="stage" low top={<AppBar title={call.title} close onBack={leave} />} bottom={<><Button size="cook" icon="mic" block disabled={talk.state === 'connecting'} onClick={start}>{talk.state === 'connecting' ? 'Connecting…' : 'Start talking'}</Button><Button variant="quiet" block onClick={async () => toast(await shareWithHer(`${call.title} on Andaaz Se`, target, ''))}>Send it to her phone</Button></>}>
          <h1 className="type-display">Hand {name} the phone</h1>
          <p className="type-heading as-muted">Our AI asks, she talks. Or put her on speaker nearby.</p>
          {talk.problem && <Banner tone="error">{MIC_PROBLEM[talk.problem]}</Banner>}
        </Screen>
      );
    }
    return (
      <Screen tone="stage" top={<AppBar title={lines.length > 2 ? `${name}, ${clock(tick)}` : call.title} />} bottom={<Button variant="danger" size="cook" icon="phone-end" block onClick={talk.stop}>End call</Button>}>
        <CallStatus name={name} status={`On the call, ${clock(tick)}`} speaking={!talk.speaking} />
        {log}
      </Screen>
    );
  }

  return (
    <Screen tone="stage" low={!lines.length} top={<AppBar title={call.title} close onBack={() => router.replace(call.mode === 'live' ? cook(false) : '/recipes')} />}>
      <CallStatus name={name} status={call.status === 'live' ? 'On the call' : 'Ringing…'} speaking={call.status === 'live'} />
      {lines.length ? log : <p className="type-body as-muted">She talks to our AI on her own phone. You can leave this page, it will finish by itself.</p>}
      {problem && <Banner tone="offline">{problem}</Banner>}
    </Screen>
  );
}
