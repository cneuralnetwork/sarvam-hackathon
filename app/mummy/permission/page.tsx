'use client';
import { ConsentRows } from '@/components/consent';
import { AppBar, Screen } from '@/components/ui';

export default function Permission() {
  return (
    <Screen top={<AppBar title="Her permission" parent="/mummy" />}>
      <h1 className="type-title">What did she agree to?</h1>
      <p className="type-body">Turn on only what she said yes to. She can change her mind any time.</p>
      <ConsentRows />
    </Screen>
  );
}
