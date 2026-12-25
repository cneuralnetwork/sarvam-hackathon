'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AppBar, Banner, Button, ChipGroup, List, Loading, PageThumb, Row, Screen, Sheet, useSheet } from '@/components/ui';
import { toast } from '@/components/shell';
import { LANGUAGES, MORE_LANGUAGES } from '@/lib/languages';
import { setScan, useApp, useScan } from '@/lib/store';

const MAX = 5;

export default function Scan() {
  const router = useRouter();
  const { mom, preview } = useApp();
  const { photos } = useScan();
  const [language, setLanguage] = useState(mom?.language ?? 'हिन्दी');
  const [phase, setPhase] = useState<'add' | 'reading' | 'blurry'>('add');
  const [page, setPage] = useState(1);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const replace = useRef(false);
  const sheet = useSheet<'languages'>();

  useEffect(() => {
    if (phase !== 'reading') return;
    const t = setTimeout(() => {
      if (page < photos.length) return setPage(page + 1);
      if (preview.blurry) return setPhase('blurry');
      router.replace('/new/scan/check');
    }, 1800);
    return () => clearTimeout(t);
  }, [phase, page, photos.length, preview.blurry, router]);

  const add = (files: FileList | null) => {
    if (!files?.length) return;
    const images = [...files].filter((f) => f.type.startsWith('image/'));
    if (!images.length) return toast('That isn’t a photo');
    const urls = images.map((f) => URL.createObjectURL(f));
    if (replace.current) {
      URL.revokeObjectURL(photos[photos.length - 1]);
      setScan({ photos: [...photos.slice(0, -1), urls[0]] });
      replace.current = false;
      setPhase('add');
      return;
    }
    if (photos.length + urls.length > MAX) toast(`Up to ${MAX} pages at a time`);
    setScan({ photos: [...photos, ...urls].slice(0, MAX) });
  };
  const inputs = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
    </>
  );

  if (phase === 'reading')
    return (
      <Screen low top={<AppBar title="Scan her notebook" onBack={() => setPhase('add')} />}>
        <Loading>Reading page {page} of {photos.length}</Loading>
        <p className="type-body as-muted">Old ink takes a little longer.</p>
      </Screen>
    );

  if (phase === 'blurry')
    return (
      <Screen top={<AppBar title="Scan her notebook" onBack={() => setPhase('add')} />} bottom={<Button icon="camera" block onClick={() => { replace.current = true; camera.current?.click(); }}>Retake page {photos.length}</Button>}>
        <Banner tone="error" title={`Page ${photos.length} is too blurry`}>Hold still and move closer to the light.</Banner>
        <div className="as-pages">{photos.map((p, i) => <PageThumb key={p} n={i + 1} src={p} state={i === photos.length - 1 ? 'failed' : undefined} />)}</div>
        {inputs}
      </Screen>
    );

  return (
    <Screen
      top={<AppBar title="Scan her notebook" parent="/new" />}
      bottom={photos.length ? <Button block onClick={() => { setPage(1); setScan({ fixed: {} }); setPhase('reading'); }}>Read {photos.length} {photos.length === 1 ? 'page' : 'pages'}</Button> : <Button icon="camera" block onClick={() => camera.current?.click()}>Take a photo</Button>}
    >
      <h1 className="type-title">Lay the page flat, near a window</h1>
      <div className="as-pages">
        {photos.length ? photos.map((p, i) => <PageThumb key={p} n={i + 1} src={p} state="added" onRemove={() => { URL.revokeObjectURL(p); setScan({ photos: photos.filter((x) => x !== p) }); }} />) : <PageThumb n={1} state="added" />}
      </div>
      <List>
        {photos.length > 0 && photos.length < MAX && <Row title="Take another photo" onClick={() => camera.current?.click()} />}
        {photos.length < MAX && <Row title="Choose from phone" onClick={() => gallery.current?.click()} />}
        <Row title="Written in" detail={language} onClick={() => sheet.open('languages')} />
      </List>
      {inputs}
      {sheet.name && (
        <Sheet title="Written in" onClose={() => sheet.close()}>
          <ChipGroup label="Language" options={[...LANGUAGES, ...MORE_LANGUAGES]} value={language} onChange={(l) => { setLanguage(l); sheet.close(); }} />
        </Sheet>
      )}
    </Screen>
  );
}
