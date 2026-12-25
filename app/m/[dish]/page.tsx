'use client';
/* What Mom sees when she opens a link: no app, no account, no English needed. */
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Button, ConsentRow, Katori, List, Screen, Wave } from '@/components/ui';
import { useApp } from '@/lib/store';

const HINDI: Record<string, string> = { kadhi: 'कढ़ी', rajma: 'राजमा', 'aloo-gobhi': 'आलू गोभी', 'gajar-halwa': 'गाजर का हलवा', bhindi: 'भिंडी' };

export default function MomLink() {
  const slug = decodeURIComponent(useParams<{ dish: string }>().dish);
  const { recipes } = useApp();
  const [phase, setPhase] = useState<'start' | 'talking' | 'done'>('start');
  const dish = HINDI[slug] ?? recipes.find((r) => r.id === slug)?.name ?? slug.replace(/-/g, ' ');
  if (slug === 'permission') return <Permission />;

  if (phase === 'done')
    return (
      <Screen tone="stage" low bottom={<Button variant="secondary" size="cook" icon="mic" block onClick={() => setPhase('talking')}>कुछ और बताना है</Button>}>
        <div lang="hi" className="as-stack">
          <Katori done={1} total={1} size={96} />
          <h1 className="type-display">शुक्रिया!</h1>
          <p className="type-heading as-muted">अब यह पेज बंद कर सकती हैं।</p>
        </div>
      </Screen>
    );
  if (phase === 'talking')
    return (
      <Screen tone="stage" low bottom={<Button variant="danger" size="cook" icon="phone-end" block onClick={() => setPhase('done')}>बात ख़त्म करें</Button>}>
        <Wave active label="सुन रहे हैं" />
        <div lang="hi" className="as-stack">
          <h1 className="type-display">बोलिए, सुन रहे हैं</h1>
          <p className="type-heading as-muted">जैसे घर पर बताती हैं, वैसे ही</p>
        </div>
      </Screen>
    );
  return (
    <Screen tone="stage" low bottom={<Button size="cook" icon="mic" block onClick={() => setPhase('talking')}>बात शुरू करें</Button>}>
      <div lang="hi" className="as-stack">
        <h1 className="type-display">आपसे {dish} सीखनी है</h1>
        <p className="type-heading as-muted">एक AI आपसे रेसिपी पूछेगा। बातचीत रिकॉर्ड होगी, ताकि घर वाले सुन सकें।</p>
      </div>
    </Screen>
  );
}

/** She decides on her own phone. Without a backend her choice stays on this page. */
function Permission() {
  const [yes, setYes] = useState({ call: false, record: false, voice: false });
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
    <Screen bottom={<Button size="cook" block onClick={() => setSaved(true)}>ठीक है</Button>}>
      <h1 lang="hi" className="type-title as-page-title">आप किस बात के लिए हाँ कहती हैं?</h1>
      <List>
        <ConsentRow title="मुझे कॉल कर सकते हैं" on={yes.call} onChange={(call) => setYes({ ...yes, call })}>एक AI रेसिपी पूछेगा, आपके बताए समय पर।</ConsentRow>
        <ConsentRow title="कॉल रिकॉर्ड कर सकते हैं" on={yes.record} onChange={(record) => setYes({ ...yes, record, voice: record && yes.voice })}>ताकि घर वाले आपकी बात फिर सुन सकें।</ConsentRow>
        <ConsentRow title="मेरी आवाज़ की नकल बना सकते हैं" on={yes.voice} onChange={(voice) => setYes({ ...yes, voice, record: voice || yes.record })}>सिर्फ़ घर की रेसिपी पढ़ने के लिए। इसमें रिकॉर्डिंग भी शामिल है।</ConsentRow>
      </List>
    </Screen>
  );
}
