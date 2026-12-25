'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AppBar, Button, PhoneField, Screen, TextField } from '@/components/ui';
import { toast } from '@/components/shell';
import { loadSamples, update } from '@/lib/store';

export default function SignIn() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();

  const submit = () => {
    if (!sent) {
      if (phone.length < 10) return setError('This number is too short. Add all 10 digits.');
      setError(undefined);
      return setSent(true);
    }
    if (code.length < 6) return setError('The code has 6 digits.');
    loadSamples();
    update((s) => ({ ...s, phone }));
    router.replace('/recipes');
  };

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Screen
        top={<AppBar title="Sign in" parent="/" onBack={sent ? () => { setSent(false); setError(undefined); } : undefined} />}
        bottom={<><Button type="submit" block>{sent ? 'Sign in' : 'Send code'}</Button>{sent && <Button variant="quiet" block onClick={() => toast('Code sent again')}>Send it again</Button>}</>}
      >
        <h1 className="type-title">{sent ? 'What’s the code?' : 'What’s your number?'}</h1>
        {sent ? (
          <TextField key="code" autoFocus label={`Sent to +91 ${phone.slice(0, 5)} ${phone.slice(5)}`} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(undefined); }} error={error} help="Preview: any 6 digits work. No text is sent." />
        ) : (
          <PhoneField key="phone" autoFocus label="Phone number" autoComplete="tel-national" value={phone} onChange={(v) => { setPhone(v); setError(undefined); }} error={error} help="We’ll text you a code." />
        )}
      </Screen>
    </form>
  );
}
