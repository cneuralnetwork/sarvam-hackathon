export type Status = 'confirmed' | 'vague' | 'missing' | 'unreadable' | 'conflict';

export type Source = { kind: 'call' | 'page'; label: string; /** Her recording was deleted. The words stay. */ deleted?: boolean; /** The recording of these words. */ clip?: string; /** Which call it came from. */ call?: string; /** No recording was kept or found for these words. */ silent?: boolean };

/** What Mom will say when she is asked. Sample data only; the real answer comes from the call. */
export type SampleAnswer = { qty?: number; unit?: string; text?: string; quote: string };

export type Fact = {
  id: string;
  name: string;
  group: 'ingredient' | 'method';
  status: Status;
  /** A number that scales with servings, with her unit. */
  qty?: number;
  unit?: string;
  /** Anything that does not scale: "do ubaal aane tak". */
  text?: string;
  /** Her exact words. */
  quote?: string;
  source?: Source;
  /** Her unit in her own script, for reading aloud. */
  unitSay?: string;
  /** How the agent (or you, in Cook Mode) would ask it. */
  question: string;
  why?: string;
  /** Words that point a spoken question at this fact. */
  keywords: string[];
  /** The person chose not to ask this one. */
  dismissed?: boolean;
  sample?: SampleAnswer;
};

export type Step = { text: string; en: string; cue?: string; cueEn?: string; minutes?: number; /** The step in her own script, for reading aloud. */ say?: string };

export type Recipe = {
  id: string;
  name: string;
  /** How many people her amounts are for. */
  servings: number;
  /** She never said how many people, so 4 is only a starting point. */
  servingsGuess?: boolean;
  /** How many you are cooking for. */
  cookFor?: number;
  facts: Fact[];
  steps: Step[];
  tip?: { quote: string; source: Source };
  note?: string;
};

export type Unit = { id: string; icon: 'katori' | 'fistful' | 'chai-spoon' | 'pinch'; name: string; note: string; value?: string };

export type Mom = {
  name: string;
  phone: string;
  language: string;
  hours: string;
  consent: { call: boolean; record: boolean; voice: boolean };
  voice: 'none' | 'ready';
  units: Unit[];
};

export type Timer = { label: string; endsAt: number; pausedLeft?: number };

export type Settings = {
  theme: 'system' | 'dark' | 'light';
  readAloud: boolean;
  awake: boolean;
  /** null until the person has chosen between voice and buttons. */
  mic: 'on' | 'off' | null;
};

/** Switches that force a state that is hard to reach by hand. */
export type Preview = { noAnswer: boolean; lateNight: boolean; blurry: boolean; micBlocked: boolean; offline: boolean };

export type State = {
  signedIn: boolean;
  phone: string;
  mom: Mom | null;
  recipes: Recipe[];
  timer: Timer | null;
  callbacks: { recipe: string; when: string }[];
  /** What the server can do. null: no Sarvam key, so sample content is shown. */
  live: { calls: 'phone' | 'browser' | 'none' } | null;
  settings: Settings;
  preview: Preview;
};

export type Line = { who: 'mom' | 'ai'; text: string; /** The fact this line answers. */ fact?: string };
export type CallMode = 'capture' | 'fill' | 'live';
