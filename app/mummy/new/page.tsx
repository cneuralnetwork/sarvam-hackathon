'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConsentRows } from '@/components/consent';
import { AppBar, Button, ChipGroup, PhoneField, Screen, Section, Sheet, TextField, useSheet } from '@/components/ui';
import { LANGUAGES, MORE_LANGUAGES } from '@/lib/languages';
import { setMom, useApp } from '@/lib/store';

export default function AddMom() {
  const router = useRouter();
  const { mom } = useApp();
  const sheet = useSheet<'languages'>();
  const [name, setName] = useState(mom?.name ?? '');
  const [phone, setPhone] = useState(mom?.phone ?? '');
  const [language, setLanguage] = useState(mom?.language ?? 'हिन्दी');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [step, setStep] = useState<1 | 2>(1);
  const chips = LANGUAGES.includes(language) ? LANGUAGES : [language, ...LANGUAGES.slice(0, 4)];

  const next = () => {
    const e = { name: name.trim() ? undefined : 'Add what you call her.', phone: phone.length === 10 ? undefined : 'This number is too short. Add all 10 digits.' };
    setErrors(e);
    if (e.name || e.phone) return;
    setMom({ name: name.trim(), phone, language });
    if (mom) router.back();
    else setStep(2);
  };

  if (step === 2) return <ConsentStep onBack={() => setStep(1)} />;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); next(); }}>
      <Screen top={<AppBar title={mom ? 'Her details' : 'Add Mummy'} parent="/" />} bottom={<Button type="submit" block>{mom ? 'Save' : 'Next'}</Button>}>
        <h1 className="type-title">Who cooks the food you miss?</h1>
        <TextField label="What you call her" placeholder="Mummy" autoComplete="off" value={name} onChange={(e) => { setName(e.target.value); setErrors({ ...errors, name: undefined }); }} error={errors.name} />
        <PhoneField label="Her phone number" autoComplete="off" value={phone} onChange={(v) => { setPhone(v); setErrors({ ...errors, phone: undefined }); }} error={errors.phone} />
        <Section title="She speaks">
          <ChipGroup label="Language" options={[...chips, 'More']} value={language} onChange={(l) => (l === 'More' ? sheet.open('languages') : setLanguage(l))} />
        </Section>
        {sheet.name && (
          <Sheet title="She speaks" onClose={() => sheet.close()}>
            <ChipGroup label="More languages" options={MORE_LANGUAGES} value={language} onChange={(l) => { setLanguage(l); sheet.close(); }} />
          </Sheet>
        )}
      </Screen>
    </form>
  );
}

function ConsentStep({ onBack }: { onBack: () => void }) {
  const router = useRouter();
  return (
    <Screen top={<AppBar title="Her permission" onBack={onBack} />} bottom={<Button block onClick={() => router.replace('/new')}>Save</Button>}>
      <h1 className="type-title">Ask her first</h1>
      <p className="type-body">Turn on only what she said yes to. She can change her mind any time.</p>
      <ConsentRows />
    </Screen>
  );
}
