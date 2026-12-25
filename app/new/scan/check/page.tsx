'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AppBar, Banner, Button, PageThumb, Screen, Sheet, StatusTag, TextField, useSheet } from '@/components/ui';
import { toAsk, slug } from '@/lib/recipe';
import { scanned, scannedRecipe, type Unclear } from '@/lib/sample';
import { addRecipe, getState, setScan, useApp, useScan } from '@/lib/store';

export default function CheckScan() {
  const router = useRouter();
  const { mom } = useApp();
  const { photos, fixed } = useScan();
  const sheet = useSheet<'fix'>();
  const [word, setWord] = useState<Unclear>();
  const [text, setText] = useState('');
  const name = mom?.name ?? 'Mummy';
  const left = scanned.parts.filter((p) => typeof p !== 'string' && !fixed[p.id]).length;

  const save = () => {
    const id = slug(scanned.name, getState().recipes.map((r) => r.id));
    const recipe = scannedRecipe(id, fixed);
    addRecipe(recipe);
    photos.forEach((p) => URL.revokeObjectURL(p));
    setScan({ photos: [], fixed: {} });
    router.replace(toAsk(recipe).length ? `/recipes/${id}/ask` : `/recipes/${id}`);
  };

  return (
    <Screen top={<AppBar title="Check the page" parent="/new/scan" />} bottom={<Button block onClick={save}>Looks right</Button>}>
      <div className="as-between" style={{ justifyContent: 'flex-start' }}>
        <PageThumb n={1} src={photos[0]} />
        <div className="as-sec">
          <h1 className="type-title">{scanned.name}</h1>
          {left ? <StatusTag status="unreadable">{left} unclear {left === 1 ? 'word' : 'words'}</StatusTag> : <StatusTag status="confirmed">All clear</StatusTag>}
        </div>
      </div>
      <p className="as-scan type-body">
        {scanned.parts.map((p, i) =>
          typeof p === 'string' ? <span key={i}>{p}</span> : fixed[p.id] ? <span key={i}>{fixed[p.id]}</span> : (
            <button key={i} type="button" className="as-scan__u" aria-label={`Unclear: ${p.word}. Fix it`} onClick={() => { setWord(p); setText(p.word); sheet.open('fix'); }}>{p.word}</button>
          ),
        )}
      </p>
      <p className="type-caption as-muted">Not sure? Leave it. We’ll ask {name}.</p>
      <Banner>Preview: this is sample text, not what’s in your photo.</Banner>
      {sheet.name && word && (
        <Sheet title="What does this say?" onClose={() => sheet.close()}>
          <form className="as-sec" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; setScan({ fixed: { ...fixed, [word.id]: text.trim() } }); sheet.close(); }}>
            <TextField label="We read" value={text} autoComplete="off" onChange={(e) => setText(e.target.value)} />
            <Button type="submit" block disabled={!text.trim()}>Save</Button>
            <Button variant="secondary" icon="phone" block onClick={() => sheet.close()}>Ask {name} instead</Button>
          </form>
        </Sheet>
      )}
    </Screen>
  );
}
