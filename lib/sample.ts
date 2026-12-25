/* Sample content. Everything here stands in for the backend: calls, scans and Mom's answers. */
import type { Fact, Line, Mom, Recipe, State } from './types';

const call = (label: string) => ({ kind: 'call' as const, label });
const page = (n: number) => ({ kind: 'page' as const, label: `Notebook, page ${n}` });

type Extra = Partial<Fact> & Pick<Fact, 'question' | 'keywords'>;
const ing = (id: string, name: string, qty: number, unit: string, x: Extra): Fact => ({ id, name, qty, unit, group: 'ingredient', status: 'confirmed', ...x });
const how = (id: string, name: string, text: string, x: Extra): Fact => ({ id, name, text, group: 'method', status: 'confirmed', ...x });

export const sampleMom: Mom = {
  name: 'Mummy',
  phone: '5550100199',
  language: 'हिन्दी',
  hours: '5 to 8 pm',
  consent: { call: true, record: true, voice: false },
  voice: 'none',
  units: [
    { id: 'katori', icon: 'katori', name: 'Ek katori', note: 'The small steel one', value: '10 tbsp' },
    { id: 'muthi', icon: 'fistful', name: 'Ek muthi', note: 'Her hand, not yours', value: '3 tbsp' },
    { id: 'chai', icon: 'chai-spoon', name: 'Chai chammach', note: 'Level, not heaped', value: '1 tsp' },
    { id: 'chutki', icon: 'pinch', name: 'Ek chutki', note: 'She hasn’t said yet' },
  ],
};

/** Before she has told us anything. */
export const newMom: Mom = { ...sampleMom, consent: { call: false, record: false, voice: false }, units: sampleMom.units.map((u) => ({ ...u, value: undefined, note: 'She hasn’t said yet' })) };

const rajma: Recipe = {
  id: 'rajma',
  name: 'Rajma',
  servings: 4,
  tip: { quote: 'Raat ko bhigona mat bhoolna.', source: call('Call on Sunday, 3:02') },
  facts: [
    ing('rajma', 'Rajma', 1.5, 'katori', { question: 'Kitna rajma?', quote: 'Dedh katori le lo, chaar log ke liye.', source: call('Call, 0:48'), keywords: ['rajma', 'beans'] }),
    ing('pyaaz', 'Pyaaz', 2, 'bade', { question: 'Kitne pyaaz?', quote: 'Do bade pyaaz, bareek kaatna.', source: call('Call, 1:20'), keywords: ['pyaaz', 'pyaz', 'onion'] }),
    ing('tamatar', 'Tamatar', 3, 'laal', { question: 'Kitne tamatar?', quote: 'Teen tamatar, ekdum laal wale.', source: call('Call, 1:31'), keywords: ['tamatar', 'tomato'] }),
    ing('adrak', 'Adrak lehsun', 1, 'bada chammach', { question: 'Adrak lehsun kitna?', quote: 'Ek bada chammach, taaza kuta hua.', source: call('Call, 1:44'), keywords: ['adrak', 'lehsun', 'ginger', 'garlic'] }),
    ing('mirch', 'Lal mirch', 1, 'chai chammach', { question: 'Kitni mirch?', quote: 'Ek chammach. Tumhe teekha kam pasand hai.', source: call('Call, 1:58'), keywords: ['mirch', 'chilli', 'teekha'] }),
    ing('namak', 'Namak', 1.5, 'chai chammach', { question: 'Kitna namak?', quote: 'Dedh chai chammach. Baad mein chakh lena.', source: call('Call, 2:14'), keywords: ['namak', 'salt'] }),
    how('seeti', 'Seeti', '6 seeti', { question: 'Kitni seeti?', quote: 'Chhe seeti, phir gas band.', source: call('Call, 2:26'), keywords: ['seeti', 'whistle', 'cooker'] }),
    how('masala', 'Masala kab ready?', 'Jab tel alag ho jaye', { question: 'Masala kab ready hai?', quote: 'Jab tel alag ho jaye, tab samajh jao.', source: call('Call, 2:41'), keywords: ['masala', 'ready', 'tel'] }),
    how('garam', 'Garam masala', 'Bilkul end mein', { question: 'Garam masala kab?', quote: 'Bilkul end mein, warna khushboo ud jaati hai.', source: call('Call, 2:55'), keywords: ['garam'] }),
  ],
  steps: [
    { text: 'Rajma raat bhar bhigo do', en: 'Soak the rajma overnight', cue: 'Subah tak phool jaye', cueEn: 'It should swell by morning' },
    { text: 'Cooker mein 6 seeti lagao', en: 'Pressure cook for 6 whistles', cue: 'Daana ungli se dab jaye', cueEn: 'A bean should squash between your fingers', minutes: 20 },
    { text: 'Pyaaz sunehra hone do', en: 'Fry the onions until golden', cue: 'Kinare bhoore ho jaye', cueEn: 'The edges should brown' },
    { text: 'Adrak lehsun aur tamatar daalo', en: 'Add ginger, garlic and tomatoes', cue: 'Kacchi khushboo chali jaye', cueEn: 'The raw smell should go' },
    { text: 'Masala dhimi aanch par bhuno', en: 'Fry the masala on a low flame', cue: 'Jab tel alag ho jaye', cueEn: 'Until the oil separates' },
    { text: 'Rajma milao, dhak kar pakao', en: 'Add the rajma, cover and cook', cue: 'Gravy gaadhi ho jaye', cueEn: 'The gravy should thicken', minutes: 15 },
    { text: 'Garam masala daal kar gas band', en: 'Add garam masala, turn off the gas' },
  ],
};

const kadhi: Recipe = {
  id: 'kadhi',
  name: 'Kadhi',
  servings: 4,
  tip: { quote: 'Chalate rehna, nahi toh phat jayegi.', source: call('Call on Sunday, 2:20') },
  facts: [
    { id: 'namak', name: 'Namak', group: 'ingredient', status: 'missing', question: 'Kitna namak?', why: 'She never said.', keywords: ['namak', 'salt'], sample: { qty: 2, unit: 'chai chammach', quote: 'Do chai chammach. Ubaal aane ke baad daalna.' } },
    { id: 'dahi', name: 'Dahi', group: 'ingredient', status: 'conflict', text: '2 or 3 katori', source: { kind: 'call', label: 'Call and page 1' }, question: 'Dahi do katori ya teen?', why: 'The call says 2, page 1 says 3.', keywords: ['dahi', 'curd', 'yogurt'], sample: { qty: 2, unit: 'katori', quote: 'Do katori, khatti wali. Teen toh purana hisaab tha.' } },
    ing('besan', 'Besan', 4, 'bade chammach', { question: 'Kitna besan?', quote: 'Bade wale. Chaar.', source: call('Call, 1:42'), keywords: ['besan'] }),
    ing('paani', 'Paani', 5, 'katori', { question: 'Kitna paani?', quote: 'Paanch katori, patli rakhni hai.', source: call('Call, 1:50'), keywords: ['paani', 'pani', 'water'] }),
    ing('haldi', 'Haldi', 0.5, 'chai chammach', { question: 'Kitni haldi?', quote: 'Aadha chammach bas.', source: call('Call, 2:02'), keywords: ['haldi', 'turmeric'] }),
    ing('methi', 'Methi dana', 1, 'chutki', { question: 'Methi kitni?', quote: 'Ek chutki methi, zyada nahi, kadvi ho jayegi.', source: call('Call, 2:31'), keywords: ['methi'] }),
    how('ubaal', 'Kitni der pakana', 'Do ubaal aane tak', { question: 'Kitni der pakana hai?', quote: 'Do ubaal aane do, phir dhimi aanch.', source: call('Call, 2:12'), keywords: ['der', 'pakana', 'ubaal', 'time'] }),
    how('tadka', 'Tadka', 'Sabse aakhir mein', { question: 'Tadka kab lagana hai?', quote: 'Tadka sabse aakhir mein.', source: call('Call, 2:44'), keywords: ['tadka'] }),
  ],
  steps: [
    { text: 'Dahi aur besan phaint lo', en: 'Whisk the curd and besan', cue: 'Ek bhi gaanth na rahe', cueEn: 'No lumps left' },
    { text: 'Paani aur haldi milao', en: 'Mix in the water and turmeric' },
    { text: 'Chalate hue ubaal aane do', en: 'Bring to a boil, stirring all the time', cue: 'Do ubaal aane tak', cueEn: 'Until it boils up twice' },
    { text: 'Namak daalo', en: 'Add the salt' },
    { text: 'Dhimi aanch par pakne do', en: 'Simmer on a low flame', cue: 'Chammach par parat jam jaye', cueEn: 'It should coat the spoon', minutes: 25 },
    { text: 'Methi ka tadka lagao', en: 'Finish with a methi tadka' },
  ],
};

const alooGobhi: Recipe = {
  id: 'aloo-gobhi',
  name: 'Aloo gobhi',
  servings: 4,
  facts: [
    { id: 'namak', name: 'Namak', group: 'ingredient', status: 'missing', source: page(3), question: 'Namak kitna? Chai ka chammach ya bada?', why: 'The page says “andaaz se”.', keywords: ['namak', 'salt'], sample: { qty: 1, unit: 'chai chammach', quote: 'Ek chai chammach. Baad mein chakh lena.' } },
    { id: 'ajwain', name: 'Ajwain', group: 'ingredient', status: 'unreadable', text: 'ajwain?', source: page(3), question: 'Tel mein ajwain ya jeera?', why: 'The ink has faded.', keywords: ['ajwain', 'jeera', 'tel'], sample: { text: 'Ajwain, aadha chammach', quote: 'Ajwain! Jeera nahi, gobhi ke saath ajwain.' } },
    ing('gobhi', 'Gobhi', 1, 'phool', { question: 'Kitni gobhi?', quote: '1 phool gobhi, bade tukde', source: page(3), keywords: ['gobhi', 'cauliflower'] }),
    ing('aloo', 'Aloo', 3, 'medium', { question: 'Kitne aloo?', quote: '3 aloo', source: page(3), keywords: ['aloo', 'potato'] }),
    ing('haldi', 'Haldi', 0.5, 'chai chammach', { question: 'Kitni haldi?', quote: 'haldi 1/2 chammach', source: page(3), keywords: ['haldi'] }),
    { id: 'done', name: 'Kab pak gayi?', group: 'method', status: 'vague', text: '“pak jaye”', quote: 'pak jaye', source: page(3), question: 'Kaise pata chalega gobhi pak gayi?', why: '“Pak jaye” could mean many things.', keywords: ['pak', 'ready', 'done', 'der'], sample: { text: 'Chaaku aaram se jaye', quote: 'Chaaku aaram se andar jaye, bas.' } },
    how('dhakna', 'Dhakna', 'Dhak kar', { question: 'Dhak kar ya khula?', quote: 'dhak kar pakao', source: page(3), keywords: ['dhak', 'lid', 'khula'] }),
  ],
  steps: [
    { text: 'Gobhi ke bade tukde karo', en: 'Cut the gobhi into large florets' },
    { text: 'Tel mein ajwain daalo, phir aloo', en: 'Ajwain in hot oil, then the potatoes' },
    { text: 'Gobhi, haldi aur namak milao', en: 'Add the gobhi, turmeric and salt' },
    { text: 'Dhak kar pakao', en: 'Cover and cook', minutes: 10 },
  ],
};

export const sampleRecipes: Recipe[] = [alooGobhi, kadhi, rajma];

export const emptyState: State = {
  signedIn: false,
  phone: '',
  mom: null,
  recipes: [],
  timer: null,
  callbacks: [],
  live: null,
  settings: { theme: 'system', readAloud: true, awake: true, mic: null },
  preview: { noAnswer: false, lateNight: false, blurry: false, micBlocked: false, offline: false },
};

/* ---------- a new recipe told on a call ---------- */

export const greeting = (dish: string) => `Namaste aunty, main Andaaz Se ka AI hoon. ${dish} ki recipe poochni thi. Kya main call record kar sakta hoon?`;

export const captureLines = (dish: string): Line[] => [
  { who: 'ai', text: greeting(dish) },
  { who: 'mom', text: 'Haan haan beta, poocho.' },
  { who: 'mom', text: 'Pehle do pyaaz kaat lo. Tel garam karke pyaaz bhuno.' },
  { who: 'ai', text: 'Tel kitna? Bada chammach ya chai wala?' },
  { who: 'mom', text: 'Bade wale. Teen.' },
  { who: 'mom', text: 'Phir sabzi daalo, aadha kilo. Namak, thoda sa amchur.' },
  { who: 'ai', text: 'Thoda matlab? Aadha chammach ya poora?' },
  { who: 'mom', text: 'Aadha. Khatta zyada nahi chahiye.' },
  { who: 'ai', text: 'Kaise pata chalega ki ban gayi?' },
  { who: 'mom', text: 'Jab kinare karare ho jaye.' },
  { who: 'mom', text: 'Accha, darwaze par koi hai. Baad mein karna.' },
];

export const capturedRecipe = (id: string, name: string): Recipe => ({
  id,
  name,
  servings: 4,
  tip: { quote: 'Khatta zyada nahi chahiye.', source: call('Today, 1:22') },
  facts: [
    { id: 'namak', name: 'Namak', group: 'ingredient', status: 'missing', question: 'Kitna namak?', why: 'She had to go before we could ask.', keywords: ['namak', 'salt'], sample: { qty: 1, unit: 'chai chammach', quote: 'Ek chammach, aur last mein daalna.' } },
    ing('sabzi', name, 0.5, 'kilo', { question: `${name} kitni?`, quote: 'Phir sabzi daalo, aadha kilo.', source: call('Today, 1:04'), keywords: [name.toLowerCase(), 'sabzi'] }),
    ing('pyaaz', 'Pyaaz', 2, '', { question: 'Kitne pyaaz?', quote: 'Pehle do pyaaz kaat lo.', source: call('Today, 0:21'), keywords: ['pyaaz', 'onion'] }),
    ing('tel', 'Tel', 3, 'bade chammach', { question: 'Kitna tel?', quote: 'Bade wale. Teen.', source: call('Today, 0:46'), keywords: ['tel', 'oil'] }),
    ing('amchur', 'Amchur', 0.5, 'chai chammach', { question: 'Kitna amchur?', quote: 'Aadha. Khatta zyada nahi chahiye.', source: call('Today, 1:22'), keywords: ['amchur'] }),
    how('done', 'Kab ban gayi?', 'Jab kinare karare ho jaye', { question: 'Kaise pata chalega ban gayi?', quote: 'Jab kinare karare ho jaye.', source: call('Today, 1:40'), keywords: ['ban', 'ready', 'done', 'der'] }),
  ],
  steps: [
    { text: 'Pyaaz tel mein bhuno', en: 'Fry the onions in oil' },
    { text: `${name} daalo, khula pakao`, en: `Add the ${name.toLowerCase()} and cook uncovered`, minutes: 12 },
    { text: 'Namak aur amchur milao', en: 'Add the salt and amchur', cue: 'Kinare karare ho jaye', cueEn: 'The edges should crisp up' },
  ],
});

/* ---------- a scanned notebook page ---------- */

export type Unclear = { id: string; word: string };
export const scanned = {
  name: 'Gajar halwa',
  parts: ['Gajar 1 kilo, kaddukas karo. Doodh ', { id: 'doodh', word: '1 litre' }, ' daal kar pakao jab tak sookh jaye. Cheeni andaaz se. ', { id: 'ghee', word: '4 chammach' }, ' ghee daal kar bhuno.'] as (string | Unclear)[],
};

export const scannedRecipe = (id: string, fixed: Record<string, string>): Recipe => ({
  id,
  name: scanned.name,
  servings: 6,
  facts: [
    { id: 'cheeni', name: 'Cheeni', group: 'ingredient', status: 'missing', source: page(1), question: 'Cheeni kitni? Katori se batao.', why: 'The page says “andaaz se”.', keywords: ['cheeni', 'sugar', 'meetha'], sample: { qty: 1, unit: 'katori', quote: 'Ek katori. Gajar meethi ho toh thodi kam.' } },
    unclear('doodh', 'Doodh', '1 litre', fixed, 'Doodh ek litre hi hai na?', ['doodh', 'milk'], { qty: 1, unit: 'litre', quote: 'Haan, ek litre. Full cream.' }),
    unclear('ghee', 'Ghee', '4 chammach', fixed, 'Ghee chaar chammach, bade wale?', ['ghee'], { qty: 4, unit: 'bade chammach', quote: 'Bade wale chaar. Kanjoosi mat karna.' }),
    ing('gajar', 'Gajar', 1, 'kilo', { question: 'Kitni gajar?', quote: 'Gajar 1 kilo, kaddukas karo', source: page(1), keywords: ['gajar', 'carrot'] }),
    how('sookh', 'Kab tak pakana', 'Jab tak sookh jaye', { question: 'Kab tak pakana hai?', quote: 'pakao jab tak sookh jaye', source: page(1), keywords: ['kab', 'der', 'pakana', 'ready'] }),
  ],
  steps: [
    { text: 'Gajar kaddukas karo', en: 'Grate the carrots' },
    { text: 'Doodh mein dhimi aanch par pakao', en: 'Cook in milk on a low flame', cue: 'Jab tak sookh jaye', cueEn: 'Until it dries up', minutes: 40 },
    { text: 'Cheeni milao', en: 'Stir in the sugar' },
    { text: 'Ghee daal kar bhuno', en: 'Add ghee and fry' },
  ],
});

function unclear(id: string, name: string, read: string, fixed: Record<string, string>, question: string, keywords: string[], sample: Fact['sample']): Fact {
  const base = { id, name, group: 'ingredient' as const, source: page(1), question, keywords };
  return fixed[id] ? { ...base, status: 'confirmed', text: fixed[id], quote: fixed[id] } : { ...base, status: 'unreadable', text: `${read}?`, why: 'The ink has faded.', sample };
}

/* ---------- filling gaps ---------- */

export const fillLines = (facts: Fact[], live: boolean): Line[] => [
  { who: 'ai', text: live ? 'Namaste aunty, Andaaz Se ka AI. Abhi khana ban raha hai, bas ek sawaal.' : `Namaste aunty, main Andaaz Se ka AI hoon. Bas ${facts.length === 1 ? 'ek sawaal' : `${facts.length} sawaal`} hain.` },
  { who: 'mom', text: 'Haan bolo.' },
  ...facts.flatMap((f): Line[] => [
    { who: 'ai', text: f.question },
    { who: 'mom', text: answerFor(f).quote, fact: f.id },
  ]),
  { who: 'ai', text: 'Shukriya aunty!' },
];

/** With no sample answer, she says what mothers say. It stays vague on purpose. */
export const answerFor = (f: Fact) => f.sample ?? { quote: 'Bas andaaz se. Chakh ke dekh lena.' };
