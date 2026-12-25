'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { ICONS, MARKS, type IconName } from '@/lib/icons';
import { usePlay } from '@/lib/audio';
import { toast } from './shell';
import type { Status } from '@/lib/types';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ---------- foundations ---------- */

export function Icon({ name, size = 24, label }: { name: IconName; size?: number; label?: string }) {
  const d: string = ICONS[name];
  const filled = d.startsWith('f:');
  return (
    <svg className="as-icon" width={size} height={size} viewBox="0 0 24 24" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {filled ? <path d={d.slice(2)} fill="currentColor" /> : <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="square" />}
    </svg>
  );
}

const STATUS: Record<Status, string> = { confirmed: 'Confirmed', vague: 'Vague', missing: 'Missing', unreadable: 'Unclear', conflict: 'Two answers' };

export function Mark({ status, size = 16 }: { status: Status; size?: number }) {
  return <svg className="as-mark" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={STATUS[status]} dangerouslySetInnerHTML={{ __html: MARKS[status] }} />;
}

export function StatusTag({ status, children }: { status: Status; children?: ReactNode }) {
  return (
    <span className="as-tag type-caption">
      <Mark status={status} />
      <span>{children ?? STATUS[status]}</span>
    </span>
  );
}

function level(f: number) {
  if (f <= 0) return '';
  if (f >= 1) return 'M50 2a48 48 0 1 0 0 96 48 48 0 1 0 0-96z';
  const y = 98 - 96 * f;
  const x = Math.sqrt(48 * 48 - (y - 50) * (y - 50));
  return `M${(50 - x).toFixed(2)} ${y.toFixed(2)}A48 48 0 ${f > 0.5 ? 1 : 0} 0 ${(50 + x).toFixed(2)} ${y.toFixed(2)}z`;
}

/** One bowl, filled as far as Mom's answers go. */
export function Katori({ done, total, size = 96 }: { done: number; total: number; size?: number }) {
  return (
    <svg className="as-katori" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`${done} of ${total} details known`}>
      <circle cx={50} cy={50} r={48} vectorEffect="non-scaling-stroke" />
      <path d={level(total ? done / total : 0)} />
    </svg>
  );
}

/* ---------- actions ---------- */

type Tap = { href?: string; replace?: boolean; onClick?: () => void; className?: string; children: ReactNode; label?: string; disabled?: boolean };
function Tap({ href, replace, onClick, className, children, label, disabled }: Tap) {
  return href && !disabled ? (
    <Link href={href} replace={replace} className={className} onClick={onClick} aria-label={label}>{children}</Link>
  ) : (
    <button type="button" className={className} onClick={onClick} aria-label={label} disabled={disabled}>{children}</button>
  );
}

type ButtonProps = { variant?: 'primary' | 'secondary' | 'quiet' | 'danger'; size?: 'cook'; icon?: IconName; block?: boolean; href?: string; replace?: boolean; disabled?: boolean; type?: ButtonHTMLAttributes<HTMLButtonElement>['type']; onClick?: () => void; children: ReactNode };
export function Button({ variant = 'primary', size, icon, block, type, children, ...rest }: ButtonProps) {
  const className = cx('as-btn', `as-btn--${variant}`, size && 'as-btn--cook', block && 'as-btn--block');
  const body = (
    <>
      {icon && <Icon name={icon} size={size ? 28 : 22} />}
      <span>{children}</span>
    </>
  );
  if (type === 'submit') return <button type="submit" className={className} disabled={rest.disabled}>{body}</button>;
  return <Tap className={className} {...rest}>{body}</Tap>;
}

export function IconButton({ icon, label, variant = 'plain', size, href, onClick }: { icon: IconName; label: string; variant?: 'plain' | 'outline' | 'danger'; size?: 'cook'; href?: string; onClick?: () => void }) {
  return (
    <Tap className={cx('as-ibtn', `as-ibtn--${variant}`, size && 'as-ibtn--cook')} label={label} href={href} onClick={onClick}>
      <Icon name={icon} size={size ? 32 : 24} />
    </Tap>
  );
}

/* ---------- layout ---------- */

/** Goes back like the browser does, or to `parent` when the page was opened directly. */
export function useBack(parent: string) {
  const router = useRouter();
  return () => (window.history.length > 1 ? router.back() : router.replace(parent));
}

export function AppBar({ title, parent, close, onBack, action }: { title?: string; parent?: string; close?: boolean; onBack?: () => void; action?: ReactNode }) {
  const back = useBack(parent ?? '/recipes');
  return (
    <header className="as-bar">
      <IconButton icon={close ? 'close' : 'back'} label={close ? 'Close' : 'Back'} onClick={onBack ?? back} />
      <div className="type-caption as-bar__t">{title}</div>
      {action ?? <span className="as-bar__sp" />}
    </header>
  );
}

const TABS: { id: string; icon: IconName; label: string; href: string }[] = [
  { id: 'recipes', icon: 'recipes', label: 'Recipes', href: '/recipes' },
  { id: 'new', icon: 'plus', label: 'New', href: '/new' },
  { id: 'mummy', icon: 'user', label: 'Mummy', href: '/mummy' },
];
export function TabBar({ active, momName }: { active: string; momName?: string }) {
  return (
    <nav className="as-tabs" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.id} href={t.href} className={cx('as-tab', t.id === active && 'is-on')} aria-current={t.id === active ? 'page' : undefined}>
          <Icon name={t.icon} />
          <span className="type-caption">{t.id === 'mummy' ? momName || t.label : t.label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Screen({ top, bottom, tone, low, flush, children }: { top?: ReactNode; bottom?: ReactNode; tone?: 'stage'; low?: boolean; flush?: boolean; children: ReactNode }) {
  useEffect(() => {
    // The area around the column matches the screen, so calls are black to the edges.
    document.body.classList.toggle('is-stage', tone === 'stage');
    return () => document.body.classList.remove('is-stage');
  }, [tone]);
  return (
    <div className={cx('as-screen', tone && `as-screen--${tone}`)}>
      {top}
      <main className={cx('as-screen__m', low && 'is-low')}>{children}</main>
      {bottom && <footer className={cx('as-screen__b', flush && 'is-flush')}>{bottom}</footer>}
    </div>
  );
}

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="as-sec">
      {(title || action) && (
        <div className="as-sec__h">
          <h2 className="type-caption as-muted">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export const List = ({ children }: { children: ReactNode }) => <div className="as-list">{children}</div>;

/* ---------- sheet ---------- */

/**
 * Which sheet is open, tied to browser history so the phone's Back button closes it.
 * `go` leaves for another page without stranding the sheet in history.
 */
export function useSheet<T extends string>() {
  const [name, setName] = useState<T | null>(null);
  const router = useRouter();
  const after = useRef<(() => void) | null>(null);
  useEffect(() => {
    const pop = () => {
      setName(null);
      after.current?.();
      after.current = null;
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  return {
    name,
    open: (n: T) => {
      if (!name) window.history.pushState(null, '');
      setName(n);
    },
    close: (then?: () => void) => {
      after.current = then ?? null;
      window.history.back();
    },
    go: (href: string) => {
      setName(null);
      router.replace(href);
    },
  };
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="as-dialog"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="as-sheet">
        <h2 id={id} className="type-title" tabIndex={-1} autoFocus>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/* ---------- forms ---------- */

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> & { label: string; help?: ReactNode; error?: string; prefix?: string };
export function TextField({ label, help, error, prefix, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className={cx('as-field', error && 'is-err')}>
      <label className="type-caption as-muted" htmlFor={id}>{label}</label>
      <div className="as-field__box">
        {prefix && <span className="as-field__pre">{prefix}</span>}
        <input {...input} id={id} aria-invalid={error ? true : undefined} aria-describedby={error || help ? `${id}-h` : undefined} />
      </div>
      {(error || help) && (
        <div id={`${id}-h`} className="type-caption as-field__h" role={error ? 'alert' : undefined}>
          {error && <Icon name="warning" size={18} />}
          <span>{error ?? help}</span>
        </div>
      )}
    </div>
  );
}

/** Ten digits, grouped the way people read them out. */
export function PhoneField({ value, onChange, ...rest }: Omit<FieldProps, 'value' | 'onChange'> & { value: string; onChange: (digits: string) => void }) {
  const shown = [value.slice(0, 5), value.slice(5)].filter(Boolean).join(' ');
  return <TextField {...rest} prefix="+91" type="tel" inputMode="numeric" value={shown} onChange={(e) => onChange(e.target.value.replace(/^\s*\+91/, '').replace(/\D/g, '').slice(0, 10))} />;
}

export function ChipGroup<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value?: T; onChange: (v: T) => void }) {
  return (
    <div className="as-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={o === value} className={cx('as-chip', o === value && 'is-on')} onClick={() => onChange(o)}>{o}</button>
      ))}
    </div>
  );
}

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={cx('as-switch', on && 'is-on')} onClick={() => onChange(!on)}>
      <span className="as-switch__k" />
    </button>
  );
}

export function ConsentRow({ title, on, onChange, children }: { title: string; on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <div className="as-consent">
      <div className="as-grow">
        <div className="type-label">{title}</div>
        <div className="type-caption as-muted">{children}</div>
      </div>
      <Switch label={title} on={on} onChange={onChange} />
    </div>
  );
}

export function Stepper({ label, value, min = 1, max = 20, onChange }: { label: string; value: number; min?: number; max?: number; onChange: (n: number) => void }) {
  return (
    <div className="as-stepper" role="group" aria-label={label}>
      <button type="button" aria-label="Fewer" disabled={value <= min} onClick={() => onChange(value - 1)}><span className="as-minus" /></button>
      <span className="type-title" aria-live="polite">{value}</span>
      <button type="button" aria-label="More" disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" /></button>
    </div>
  );
}

/* ---------- her words ---------- */

/** Plays Mom's recording. Sample recipes have none, so there it only shows the playing state. */
export function PlayButton({ who = 'Mummy', clip }: { who?: string; clip?: string }) {
  return clip ? <RealPlay who={who} clip={clip} /> : <SamplePlay who={who} />;
}
function RealPlay({ who, clip }: { who: string; clip: string }) {
  const url = `/api/clips/${clip}`;
  const { on, toggle } = usePlay(toast);
  return (
    <button type="button" className={cx('as-play', on && 'is-on')} aria-label={on ? 'Stop' : `Play ${who}’s recording`} aria-pressed={!!on} onClick={() => toggle(url)}>
      <Icon name={on ? 'pause' : 'play'} size={16} />
    </button>
  );
}
function SamplePlay({ who, seconds = 3 }: { who: string; seconds?: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), seconds * 1000);
    return () => clearTimeout(t);
  }, [on, seconds]);
  return (
    <button type="button" className={cx('as-play', on && 'is-on')} aria-label={on ? 'Stop' : `Play ${who}’s recording`} aria-pressed={on} onClick={() => setOn(!on)}>
      <Icon name={on ? 'pause' : 'play'} size={16} />
    </button>
  );
}

export function MomQuote({ children, source, who, playable, clip }: { children: string; source: string; who?: string; playable?: boolean; clip?: string }) {
  return (
    <figure className="as-quote">
      <blockquote className="type-quote">“{children}”</blockquote>
      <figcaption>
        {playable && <PlayButton who={who} clip={clip} />}
        <span className="type-caption as-muted">{source}</span>
      </figcaption>
    </figure>
  );
}

export function FactRow({ status, name, value, source, momName, onClick }: { status: Status; name: string; value: string; source?: string; momName: string; onClick?: () => void }) {
  const missing = status === 'missing';
  return (
    <button type="button" className="as-fact" onClick={onClick}>
      <span className="as-grow">
        <span className="type-label as-block">{name}</span>
        {source && <span className="type-caption as-muted as-block">{source}</span>}
      </span>
      <span className={cx('as-fact__v', 'type-label', missing && 'as-muted')}>{missing ? `Ask ${momName}` : value}</span>
      {status !== 'confirmed' && <Mark status={status} />}
    </button>
  );
}

export function QuestionCard({ status, why, onRemove, children }: { status: Status; why?: string; onRemove?: () => void; children: ReactNode }) {
  return (
    <div className="as-q">
      <div className="as-grow">
        <div className="type-title">{children}</div>
        <div className="type-caption as-muted as-q__w"><Mark status={status} />{why}</div>
      </div>
      {onRemove && <IconButton icon="close" label="Don’t ask this" onClick={onRemove} />}
    </div>
  );
}

/* ---------- content ---------- */

export function RecipeCard({ name, done, total, meta, href }: { name: string; done: number; total: number; meta: string; href: string }) {
  return (
    <Link href={href} className="as-recipe">
      <span className="as-grow">
        <span className="type-title as-block">{name}</span>
        <span className="type-caption as-muted as-block">{meta}</span>
      </span>
      <Katori done={done} total={total} size={28} />
    </Link>
  );
}

export function ModeCard({ icon, title, href, children }: { icon: IconName; title: string; href: string; children: ReactNode }) {
  return (
    <Link href={href} className="as-mode">
      <Icon name={icon} size={28} />
      <span>
        <span className="type-display as-block">{title}</span>
        <span className="type-body as-block as-muted">{children}</span>
      </span>
    </Link>
  );
}

type RowProps = { icon?: IconName; title: string; detail?: string; end?: ReactNode; danger?: boolean; href?: string; onClick?: () => void };
export function Row({ icon, title, detail, end, danger, href, onClick }: RowProps) {
  const className = cx('as-row', danger && 'is-danger');
  const body = (
    <>
      {icon && <Icon name={icon} size={20} />}
      <span className="as-grow type-label">{title}</span>
      {detail && <span className="type-caption as-muted as-row__d">{detail}</span>}
      {end ?? ((href || onClick) && !danger && <Icon name="chevron-right" size={16} />)}
    </>
  );
  return href || onClick ? <Tap className={className} href={href} onClick={onClick}>{body}</Tap> : <div className={className}>{body}</div>;
}

export function UnitRow({ icon, name, note, value }: { icon: IconName; name: string; note: string; value?: ReactNode }) {
  return (
    <div className="as-unit">
      <Icon name={icon} />
      <div className="as-grow">
        <div className="type-label">{name}</div>
        <div className="type-caption as-muted">{note}</div>
      </div>
      <div className={value ? 'type-title' : 'type-label as-muted'}>{value ?? 'Not known'}</div>
    </div>
  );
}

export function PageThumb({ n, src, state, onRemove }: { n: number; src?: string; state?: 'added' | 'reading' | 'failed'; onRemove?: () => void }) {
  return (
    <div className={cx('as-thumb', state === 'failed' && 'is-err')}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local photo, never optimised
        <img src={src} alt={`Notebook page ${n}`} />
      ) : (
        <div className="as-thumb__p" aria-hidden><i /><i /><i /><i /><i /></div>
      )}
      {onRemove && <IconButton icon="close" label={`Remove page ${n}`} onClick={onRemove} />}
      <div className="as-thumb__f type-caption">
        <span>Page {n}</span>
        {state !== 'added' && <span>{state === 'reading' ? 'Reading…' : state === 'failed' ? 'Too blurry' : 'Read'}</span>}
      </div>
    </div>
  );
}

/* ---------- voice and calls ---------- */

const BARS = Array.from({ length: 48 }, (_, k) => Math.round((0.12 + 0.88 * Math.abs(Math.sin(k * 0.41) * Math.cos(k * 0.93 + 1))) * 100));
export function Wave({ active, label = 'Speaking' }: { active: boolean; label?: string }) {
  return (
    <div className={cx('as-wave', active && 'is-on')} role="img" aria-label={active ? label : 'Silent'}>
      {BARS.map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${(i % 6) * 90}ms` }} />)}
    </div>
  );
}

export function CallStatus({ name, status, speaking }: { name: string; status: string; speaking: boolean }) {
  return (
    <div className="as-call">
      <Wave active={speaking} label={`${name} is speaking`} />
      <h1 className="type-display">{name}</h1>
      <div className="type-heading as-tnum as-muted">{status}</div>
    </div>
  );
}

export function Said({ mom, name, children }: { mom?: boolean; name?: string; children: ReactNode }) {
  return (
    <div className={cx('as-said', mom && 'as-said--mom')}>
      <div className="type-caption as-said__w">{mom ? name : 'Andaaz Se (AI)'}</div>
      <div className={mom ? 'type-quote' : 'type-body'}>{children}</div>
    </div>
  );
}

export type VoiceState = 'listening' | 'thinking' | 'speaking' | 'paused';
const VOICE: Record<VoiceState, IconName> = { listening: 'mic', thinking: 'more', speaking: 'speaker', paused: 'mic-off' };
/** `mom` is true only when it is her voice, real or copied. That is what turns it turmeric. */
export function VoiceBar({ state, mom, title, hint, label, onClick }: { state: VoiceState; mom?: boolean; title: string; hint: string; label: string; onClick: () => void }) {
  return (
    <div className={cx('as-voice', `as-voice--${state}`, mom && 'is-mom')}>
      <div className="as-grow" aria-live="polite">
        <div className="type-label">{title}</div>
        <div className="type-caption as-muted">{hint}</div>
      </div>
      <button type="button" className="as-voice__b" aria-label={label} onClick={onClick}><Icon name={VOICE[state]} size={28} /></button>
    </div>
  );
}

/* ---------- cook mode ---------- */

export function StepDots({ current, total }: { current: number; total: number }) {
  return (
    <div className="as-steps" role="img" aria-label={`Step ${current} of ${total}`}>
      {Array.from({ length: total }, (_, i) => <i key={i} className={i + 1 < current ? 'is-done' : i + 1 === current ? 'is-now' : ''} />)}
    </div>
  );
}

export function Answer({ question, note, children }: { question: string; note?: string; children: ReactNode }) {
  const long = typeof children === 'string' && children.length > 22;
  return (
    <div className="as-answer" aria-live="polite">
      <div className="type-heading as-muted">{question}</div>
      <div className={long ? 'type-display' : 'type-amount'}>{children}</div>
      {note && <div className="type-heading as-muted">{note}</div>}
    </div>
  );
}

/* ---------- messages ---------- */

export function Banner({ tone = 'info', title, action, children }: { tone?: 'info' | 'ok' | 'error' | 'offline'; title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className={`as-banner as-banner--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <div className="as-grow">
        {title && <div className="type-label as-banner__t">{title}</div>}
        <div className={title ? 'type-caption as-muted' : 'type-body'}>{children}</div>
      </div>
      {action}
    </div>
  );
}

export function Empty({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="as-empty">
      <Katori done={0} total={1} size={72} />
      <h1 className="type-display">{title}</h1>
      <div className="type-body as-muted">{children}</div>
      {action}
    </div>
  );
}

export function Loading({ children }: { children: ReactNode }) {
  return (
    <div className="as-load" role="status">
      <svg className="as-katori" viewBox="0 0 100 100" width={72} height={72} aria-hidden>
        <circle cx={50} cy={50} r={48} vectorEffect="non-scaling-stroke" />
        <g className="as-load__f"><path d={level(1)} /></g>
      </svg>
      <div className="type-title">{children}</div>
    </div>
  );
}
