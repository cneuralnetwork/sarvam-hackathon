'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Button, Katori, Screen } from '@/components/ui';
import { useApp } from '@/lib/store';

export default function Welcome() {
  const { signedIn, mom } = useApp();
  const router = useRouter();
  const inside = signedIn || !!mom;
  useEffect(() => {
    if (inside) router.replace('/recipes');
  }, [inside, router]);
  if (inside) return null;
  return (
    <Screen low bottom={<><Button block href="/mummy/new">Start with one dish</Button><Button block variant="quiet" href="/sign-in">I already have an account</Button></>}>
      <div className="as-low"><Katori done={5} total={9} size={168} /></div>
      <h1 className="type-display">Cook it the way Mummy makes it</h1>
      <p className="type-body as-muted">She tells it once. We ask what “thoda sa” means. You cook.</p>
    </Screen>
  );
}
