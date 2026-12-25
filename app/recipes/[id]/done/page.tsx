'use client';
import { useState } from 'react';
import { TimerBar, toast } from '@/components/shell';
import { AppBar, Button, Katori, Screen, Section, Sheet, useSheet } from '@/components/ui';
import { share } from '@/lib/hooks';
import { setRecipe } from '@/lib/store';
import { useRecipe } from '@/lib/use-recipe';

export default function Done() {
  const { recipe, name, path } = useRecipe();
  const sheet = useSheet<'note'>();
  const [text, setText] = useState(recipe.note ?? '');
  return (
    <Screen
      low
      top={<AppBar title={recipe.name} close parent={path} />}
      bottom={<><Button icon="share" block onClick={async () => toast(await share(`${recipe.name} ban gaya!`, path))}>Tell {name} how it went</Button><Button variant="quiet" block replace href="/recipes">Back to recipes</Button></>}
    >
      <div className="as-low"><Katori done={1} total={1} size={168} /></div>
      <h1 className="type-display">Ban gaya!</h1>
      {recipe.note && <Section title={`Your note, not ${name}’s`}><p className="type-heading">{recipe.note}</p></Section>}
      <Button variant="quiet" onClick={() => { setText(recipe.note ?? ''); sheet.open('note'); }}>{recipe.note ? 'Change it' : 'Leave yourself a note'}</Button>
      <TimerBar />
      {sheet.name && (
        <Sheet title="Next time…" onClose={() => sheet.close()}>
          <form className="as-sec" onSubmit={(e) => { e.preventDefault(); setRecipe(recipe.id, (r) => ({ ...r, note: text.trim() || undefined })); sheet.close(); }}>
            <textarea className="as-note" aria-label="Your note" placeholder="Less mirch, more pyaaz" value={text} onChange={(e) => setText(e.target.value)} />
            <p className="type-caption as-muted">This stays yours. It never changes what {name} said.</p>
            <Button type="submit" block>Save note</Button>
          </form>
        </Sheet>
      )}
    </Screen>
  );
}
