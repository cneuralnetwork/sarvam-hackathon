'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AppBar, Button, PhoneField, Screen, TextField } from '@/components/ui';
import { toast } from '@/components/shell';
import { api } from '@/lib/api';
import { loadSamples, refresh, update, useApp } from '@/lib/store';

export default function SignIn() {
  return useApp().live ? <WithCode /> : <Preview />;
}

/** There are no passwords. A phone that is already in gives out a code. */
function WithCode() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (code.length < 8) return setError('The code has 8 letters and numbers.');
    setBusy(true);
    try {
      await api('/api/sign-in', { json: { code } });
      await refresh();
      router.replace('/recipes');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Screen top={<AppBar title="Sign in" parent="/" />} bottom={<Button type="submit" block disabled={busy}>Sign in</Button>}>
        <h1 className="type-title">Bring your recipes here</h1>
        <TextField autoFocus label="Code from your other phone" autoCapitalize="characters" autoComplete="one-time-code" spellCheck={false} value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)); setError(undefined); }} error={error} help="On that phone: Settings, then “Use on another phone”." />
      </Screen>
    </form>
  );
}

function Preview() {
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
