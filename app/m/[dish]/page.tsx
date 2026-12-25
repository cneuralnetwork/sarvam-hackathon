'use client';
/* What Mom sees when she opens a link: no app, no account, no English needed. */
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useTalk } from '@/lib/talk';
import { Banner, Button, ConsentRow, Katori, List, Loading, Screen, Wave } from '@/components/ui';
import { useApp } from '@/lib/store';

const HINDI: Record<string, string> = { kadhi: 'कढ़ी', rajma: 'राजमा', 'aloo-gobhi': 'आलू गोभी', 'gajar-halwa': 'गाजर का हलवा', bhindi: 'भिंडी' };

type Yes = { call: boolean; record: boolean; voice: boolean };
type Open = { kind: 'talk' | 'permission'; dish: string | null; consent: Yes };

export default function MomLink() {
  return useApp().live ? <RealLink /> : <SampleLink />;
}

function RealLink() {
  const token = useParams<{ dish: string }>().dish;
  const [open, setOpen] = useState<Open>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    api<Open>(`/api/m/${token}`).then(setOpen, (e) => setError(e.message));
  }, [token]);
  if (error) return <Screen low><h1 lang="hi" className="type-title">{error}</h1></Screen>;
  if (!open) return <Screen low><Loading>खुल रहा है</Loading></Screen>;
  return open.kind === 'permission' ? <Permission first={open.consent} save={(consent) => api(`/api/m/${token}`, { json: { consent } })} /> : <RealTalk token={token} open={open} />;
}

const TROUBLE = { mic: 'माइक बंद है। ऊपर ताले पर दबाकर माइक चालू कीजिए।', 'no-mic': 'इस फ़ोन में माइक नहीं मिला।', line: 'बात जुड़ नहीं पाई। इंटरनेट देखकर फिर कोशिश कीजिए।' } as Record<string, string>;

function RealTalk({ token, open }: { token: string; open: Open }) {
  const [record, setRecord] = useState(open.consent.record);
  const talk = useTalk((call) => void api(`/api/m/${token}`, { json: { action: 'end', call }, keepalive: true }).catch(() => {}));
  const start = () => void talk.start(() => api(`/api/m/${token}`, { json: { action: 'start', record } }));
  if (talk.state === 'over') return <Done again={start} />;
  if (talk.state === 'on') return <Talking active={!talk.speaking} stop={talk.stop} />;
  return (
    <Screen tone="stage" low bottom={<Button size="cook" icon="mic" block disabled={talk.state === 'connecting'} onClick={start}>{talk.state === 'connecting' ? 'जोड़ रहे हैं…' : 'बात शुरू करें'}</Button>}>
      <div lang="hi" className="as-stack">
        <h1 className="type-display">आपसे {open.dish} सीखनी है</h1>
        <p className="type-heading as-muted">एक AI आपसे रेसिपी पूछेगा।</p>
        <List><ConsentRow title="बातचीत रिकॉर्ड कर सकते हैं" on={record} onChange={setRecord}>ताकि घर वाले आपकी बात फिर सुन सकें।</ConsentRow></List>
        {talk.problem && <Banner tone="error">{TROUBLE[talk.problem]}</Banner>}
      </div>
    </Screen>
  );
}

const Done = ({ again }: { again: () => void }) => (
  <Screen tone="stage" low bottom={<Button variant="secondary" size="cook" icon="mic" block onClick={again}>कुछ और बताना है</Button>}>
    <div lang="hi" className="as-stack">
      <Katori done={1} total={1} size={96} />
      <h1 className="type-display">शुक्रिया!</h1>
      <p className="type-heading as-muted">अब यह पेज बंद कर सकती हैं।</p>
    </div>
  </Screen>
);
const Talking = ({ active, stop }: { active: boolean; stop: () => void }) => (
  <Screen tone="stage" low bottom={<Button variant="danger" size="cook" icon="phone-end" block onClick={stop}>बात ख़त्म करें</Button>}>
    <Wave active={active} label="सुन रहे हैं" />
    <div lang="hi" className="as-stack">
      <h1 className="type-display">बोलिए, सुन रहे हैं</h1>
      <p className="type-heading as-muted">जैसे घर पर बताती हैं, वैसे ही</p>
    </div>
  </Screen>
);

function SampleLink() {
  const slug = decodeURIComponent(useParams<{ dish: string }>().dish);
  const { recipes } = useApp();
  const [phase, setPhase] = useState<'start' | 'talking' | 'done'>('start');
  const dish = HINDI[slug] ?? recipes.find((r) => r.id === slug)?.name ?? slug.replace(/-/g, ' ');
  if (slug === 'permission') return <Permission first={{ call: false, record: false, voice: false }} />;

  if (phase === 'done') return <Done again={() => setPhase('talking')} />;
  if (phase === 'talking') return <Talking active stop={() => setPhase('done')} />;
  return (
    <Screen tone="stage" low bottom={<Button size="cook" icon="mic" block onClick={() => setPhase('talking')}>बात शुरू करें</Button>}>
      <div lang="hi" className="as-stack">
        <h1 className="type-display">आपसे {dish} सीखनी है</h1>
        <p className="type-heading as-muted">एक AI आपसे रेसिपी पूछेगा। बातचीत रिकॉर्ड होगी, ताकि घर वाले सुन सकें।</p>
      </div>
    </Screen>
  );
}

/** She decides on her own phone. In the sample her choice stays on this page. */
function Permission({ first, save }: { first: Yes; save?: (yes: Yes) => Promise<unknown> }) {
  const [yes, setYes] = useState(first);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  if (saved)
    return (
      <Screen low bottom={<Button variant="secondary" block onClick={() => setSaved(false)}>बदलना है</Button>}>
        <div lang="hi" className="as-stack">
          <h1 className="type-display">शुक्रिया!</h1>
          <p className="type-heading as-muted">आप कभी भी मन बदल सकती हैं।</p>
        </div>
      </Screen>
    );
  return (
    <Screen bottom={<Button size="cook" block onClick={() => (save ? save(yes) : Promise.resolve()).then(() => setSaved(true), (e: Error) => setError(e.message))}>ठीक है</Button>}>
      {error && <Banner tone="error">{error}</Banner>}
      <h1 lang="hi" className="type-title as-page-title">आप किस बात के लिए हाँ कहती हैं?</h1>
      <List>
        <ConsentRow title="मुझे कॉल कर सकते हैं" on={yes.call} onChange={(call) => setYes({ ...yes, call })}>एक AI रेसिपी पूछेगा, आपके बताए समय पर।</ConsentRow>
        <ConsentRow title="कॉल रिकॉर्ड कर सकते हैं" on={yes.record} onChange={(record) => setYes({ ...yes, record, voice: record && yes.voice })}>ताकि घर वाले आपकी बात फिर सुन सकें।</ConsentRow>
        <ConsentRow title="मेरी आवाज़ की नकल बना सकते हैं" on={yes.voice} onChange={(voice) => setYes({ ...yes, voice, record: voice || yes.record })}>सिर्फ़ घर की रेसिपी पढ़ने के लिए। इसमें रिकॉर्डिंग भी शामिल है।</ConsentRow>
      </List>
    </Screen>
  );
}
