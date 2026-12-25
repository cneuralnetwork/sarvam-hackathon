/* Stands in for Sarvam in tests. It follows the request and response shapes in Sarvam's API docs and refuses anything else. */
import { createServer } from 'node:http';

export const log = [];
export const state = { attempts: [], interactions: [], transcripts: {}, voices: new Set(), parse: 'ok', deleteFails: 0, chatFails: 0, doubt: /amchur/i };

const RATE = 8000;
/** A stereo call: each thing Mom says is a tone of its own on the left, the agent is noise on the right. */
export const SPOKEN = [
  { at: 2, len: 2, hz: 200, text: 'हाँ बेटा पूछो' },
  { at: 6, len: 4, hz: 260, text: 'चार लोगों के लिए दो बड़े प्याज़ काट लो' },
  { at: 14, len: 3, hz: 320, text: 'बड़े वाले तीन चम्मच तेल' },
  { at: 21, len: 3, hz: 380, text: 'नमक थोड़ा सा' },
  { at: 28, len: 4, hz: 440, text: 'जब किनारे करारे हो जाएँ' },
  { at: 40, len: 3, hz: 500, text: 'एक छोटा चम्मच नमक' },
];
export function callWav() {
  const n = RATE * 46;
  const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (const s of SPOKEN) for (let i = 0; i < s.len * RATE; i++) b.writeInt16LE(Math.round(9000 * Math.sin((2 * Math.PI * s.hz * i) / RATE)), 44 + (s.at * RATE + i) * 4);
  for (let i = 0; i < n; i++) if (i % (RATE * 5) < RATE) b.writeInt16LE(Math.round(Math.random() * 12000 - 6000), 44 + i * 4 + 2);
  return b;
}
/** Hears which tones are in a clip, and when. */
export function hearTones(wav) {
  const rate = wav.readUInt32LE(24);
  const at = wav.indexOf('data') + 8;
  const x = Array.from({ length: (wav.length - at) / 2 }, (_, i) => wav.readInt16LE(at + i * 2));
  const out = [];
  const size = rate / 10;
  for (let i = 0; i + size <= x.length; i += size) {
    const part = x.slice(i, i + size);
    if (Math.max(...part) < 3000) continue;
    const hz = (part.filter((v, k) => k && part[k - 1] < 0 && v >= 0).length * rate) / size;
    const s = SPOKEN.reduce((a, b) => (Math.abs(b.hz - hz) < Math.abs(a.hz - hz) ? b : a));
    const last = out.at(-1);
    if (last?.text === s.text) last.end = (i + size) / rate;
    else out.push({ text: s.text, start: i / rate, end: (i + size) / rate });
  }
  return out;
}

const RECIPE = (page) => ({
  name: 'Bhindi', servings: page ? null : 4, servings_quote: page ? null : 'चार लोगों के लिए',
  facts: page
    ? [
        { name: 'Gajar', group: 'ingredient', status: 'confirmed', qty: 1, unit: 'kilo', unit_native: 'किलो', text: null, quote: 'गाजर 1 किलो', question: 'Kitni gajar?', why: null, keywords: ['gajar', 'carrot'], priority: 1 },
        { name: 'Doodh', group: 'ingredient', status: 'confirmed', qty: 1, unit: 'litre', unit_native: 'लीटर', text: null, quote: 'दूध 1 लीटर', question: 'Kitna doodh?', why: null, keywords: ['doodh'], priority: 1 },
        { name: 'Ghee', group: 'ingredient', status: 'confirmed', qty: 4, unit: 'chammach', unit_native: 'चम्मच', text: null, quote: '4 चममच घी', question: 'Kitna ghee?', why: null, keywords: ['ghee'], priority: 1 },
        { name: 'Cheeni', group: 'ingredient', status: 'vague', qty: null, unit: null, unit_native: null, text: null, quote: 'चीनी अंदाज़ से', question: 'Cheeni kitni?', why: 'The page says andaaz se.', keywords: ['cheeni', 'sugar'], priority: 1 },
      ]
    : [
        { name: 'Pyaaz', group: 'ingredient', status: 'confirmed', qty: 2, unit: 'bade', unit_native: 'बड़े', text: null, quote: 'दो बड़े प्याज़ काट लो', question: 'Kitne pyaaz?', why: null, keywords: ['pyaaz', 'onion'], priority: 2 },
        { name: 'Tel', group: 'ingredient', status: 'confirmed', qty: 3, unit: 'bade chammach', unit_native: 'बड़े चम्मच', text: null, quote: 'बड़े वाले तीन चम्मच तेल', question: 'Kitna tel?', why: null, keywords: ['tel', 'oil'], priority: 2 },
        { name: 'Namak', group: 'ingredient', status: 'vague', qty: null, unit: null, unit_native: null, text: null, quote: 'नमक थोड़ा सा', question: 'Namak kitna?', why: 'She said a little.', keywords: ['namak', 'salt'], priority: 1 },
        // Never said by anyone.
        { name: 'Haldi', group: 'ingredient', status: 'confirmed', qty: 1, unit: 'chammach', unit_native: 'चम्मच', text: null, quote: 'एक चम्मच हल्दी डालो', question: 'Haldi kitni?', why: null, keywords: ['haldi'], priority: 2 },
        // Said by the agent, not by her.
        { name: 'Paani', group: 'ingredient', status: 'confirmed', qty: 0.5, unit: 'katori', unit_native: 'कटोरी', text: null, quote: 'आधी कटोरी पानी', question: 'Paani kitna?', why: null, keywords: ['paani'], priority: 2 },
        // Her words, but the wrong number read into them.
        { name: 'Amchur', group: 'ingredient', status: 'confirmed', qty: 5, unit: 'chammach', unit_native: 'चम्मच', text: null, quote: 'अमचूर डालो', question: 'Amchur kitna?', why: null, keywords: ['amchur'], priority: 2 },
        { name: 'Kab ban gayi', group: 'method', status: 'confirmed', qty: null, unit: null, unit_native: null, text: 'Jab kinare karare ho jaye', quote: 'जब किनारे करारे हो जाएँ', question: 'Kaise pata chalega?', why: null, keywords: ['ready', 'done'], priority: 1 },
      ],
  steps: page
    ? [{ text: 'Gajar kaddukas karo', en: 'Grate the carrots', native: 'गाजर कद्दूकस करो', quote: 'कद्दूकस करो', cue: null, cue_en: null, minutes: 40 }]
    : [
        { text: 'Pyaaz kaato', en: 'Cut the onions', native: 'प्याज़ काटो', quote: 'प्याज़ काट लो', cue: null, cue_en: null, minutes: 12 },
        { text: 'Bhindi bhuno', en: 'Fry the bhindi', native: 'भिंडी भूनो', quote: 'जब किनारे करारे हो जाएँ', cue: 'Kinare karare ho jaye', cue_en: 'Edges crisp', minutes: null },
        { text: 'Dhaniya daalo', en: 'Add coriander', native: 'धनिया डालो', quote: 'धनिया डाल देना', cue: null, cue_en: null, minutes: null },
      ],
  measures: [], tip_quote: null,
});

function chat(body) {
  const name = body.response_format.json_schema.name;
  const user = body.messages.filter((m) => m.role === 'user')[0].content;
  if (name === 'recipe') return RECIPE(user.includes('handwritten'));
  if (name === 'page') return { name: 'Gajar halwa', unclear: ['चममच', 'not on the page'] };
  if (name === 'questions') return { questions: ['Namak kitna aunty?'] };
  if (name === 'answers') {
    const asks = user.split('Questions:\n')[1].split('\n\n')[0].split('\n');
    return { measures: user.includes('कटोरी माने दस चम्मच') ? [{ id: 'katori', value: '10 tbsp', quote: 'कटोरी माने दस चम्मच' }] : [], answers: asks.map((q, i) => ({ number: i + 1, ...(/namak/i.test(q) ? { kind: 'amount', qty: 1, unit: 'chai chammach', unit_native: 'छोटा चम्मच', text: null, quote: 'एक छोटा चम्मच नमक' } : /haldi/i.test(q) ? { kind: 'vague', qty: null, unit: null, unit_native: null, text: null, quote: 'बस अंदाज़ से' } : /paani/i.test(q) ? { kind: 'amount', qty: 9, unit: 'katori', unit_native: null, text: null, quote: 'नौ कटोरी पानी' } : { kind: 'none', qty: null, unit: null, unit_native: null, text: null, quote: null }) })) };
  }
}
function decide({ state: st, questions }) {
  return Object.fromEntries(Object.entries(questions).map(([id, q]) => {
    if (q.type === 'noul') return [id, { type: 'noul', noul: state.doubt.test(q.instructions) ? 0.1 : 0.95 }];
    const said = st.said.toLowerCase();
    const options = Object.keys(q.criteria);
    let choice = 'none';
    if (id === 'intent') choice = /अगला|next/.test(said) ? 'next' : /cricket/.test(said) ? 'ignore' : 'question';
    else choice = options.find((o) => o !== 'none' && q.criteria[o].toLowerCase().split(/[ ,.?]+/).some((w) => w.length > 3 && said.includes(w))) ?? 'none';
    return [id, { type: 'choice', choice, confidence: 0.9, probabilities: {} }];
  }));
}

export function startMock(port) {
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url, 'http://x');
    const path = decodeURIComponent(url.pathname);
    const type = req.headers['content-type'] ?? '';
    const json = type.includes('json') ? JSON.parse(raw) : null;
    const form = type.includes('multipart') ? await new Request('http://x', { method: 'POST', headers: { 'content-type': type }, body: raw }).formData() : null;
    log.push({ method: req.method, path, json, form });
    const send = (code, body, t = 'application/json') => { res.writeHead(code, { 'content-type': t }); res.end(t === 'application/json' ? JSON.stringify(body) : body); };
    const bad = (m) => { log.push({ problem: `${path}: ${m}` }); send(400, { error: { code: 'invalid_request_error', message: m } }); };
    const isAgent = /^\/(outbounds|analytics|app-runtime)\//.test(path);
    if (isAgent ? req.headers['x-api-key'] !== 'test-agent-key' : req.headers['api-subscription-key'] !== 'test-key') return send(403, { error: { code: 'invalid_api_key_error', message: 'bad key' } });

    if (path === '/v2/chat/completions') {
      if (state.chatFails > 0) { state.chatFails--; return send(503, { error: { code: 'model_overloaded', message: 'busy' } }); }
      if (!['sarvam-105b', 'sarvam-105b-conversations'].includes(json.model) || json.response_format?.type !== 'json_schema' || !json.response_format.json_schema.strict) return bad('chat request');
      return send(200, { id: 'c', object: 'chat.completion', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(chat(json)) } }] });
    }
    if (path === '/v2/systemone') {
      if (json.model !== 'sarvam-prism' || json.state === undefined || !Object.keys(json.questions).length) return bad('decision request');
      return send(200, { model: json.model, answers: decide(json), usage: { input_tokens: 1, output_tokens: 0 } });
    }
    if (path === '/translate') return send(200, { translated_text: `[${json.target_language_code}] ${json.input}`, source_language_code: 'en-IN' });
    if (path === '/text-to-speech') return json.model !== 'bulbul:v4-flash' || !json.language_code || !json.text ? bad('tts') : send(200, { request_id: '1', audios: [Buffer.from(`app:${json.text}`).toString('base64')] });
    if (path === '/speech-to-text') {
      if (form.get('model') !== 'saaras:v4') return bad('stt model');
      const wav = Buffer.from(await form.get('file').arrayBuffer());
      const heard = wav.length > 44 && wav.toString('latin1', 0, 4) === 'RIFF' ? hearTones(wav) : [];
      if ((wav.length - 44) / 2 / wav.readUInt32LE(24) > 30) return bad('longer than 30 seconds');
      const words = heard.flatMap((h) => { const w = h.text.split(' '); const d = (h.end - h.start) / w.length; return w.map((text, i) => ({ text, start: h.start + i * d, end: h.start + (i + 1) * d })); });
      return send(200, { request_id: '1', transcript: heard.map((h) => h.text).join(' '), language_code: 'hi-IN', ...(form.get('timestamp_granularity') === 'word' ? { words } : {}) });
    }
    if (path === '/voices/create') {
      const wav = Buffer.from(await form.get('file').arrayBuffer());
      const seconds = (wav.length - 44) / 2 / wav.readUInt32LE(24);
      if (!form.get('name') || !form.get('language') || seconds < 10 || seconds > 15) return bad(`voice sample of ${seconds} s`);
      const id = `svc-${state.voices.size + 1}`;
      state.voices.add(id);
      return send(201, { status: 'success', data: { voice_id: id, status: 'saved' } });
    }
    if (path === '/voices/clone') return !state.voices.has(form.get('voice_id')) || form.get('text').length > 1000 ? bad('clone') : send(200, { audio_b64: Buffer.from(`mom:${form.get('text')}`).toString('base64'), audio: '', request_id: '1' });
    if (path.startsWith('/voices/delete/') && req.method === 'DELETE') {
      if (state.deleteFails > 0) { state.deleteFails--; return send(500, { error: { code: 'internal_server_error', message: 'x' } }); }
      state.voices.delete(path.split('/').pop());
      res.writeHead(204);
      return res.end();
    }
    if (path === '/doc-ai/v1/job/parse') {
      if (form.get('content_type') !== 'handwritten' || form.get('output_format') !== 'md' || !form.getAll('file').length) return bad('parse');
      return send(201, { job_id: 'job-1', status: 'pending', run_id: 'r' });
    }
    if (path === '/doc-ai/v1/job/job-1/status') return send(200, state.parse === 'unreadable' ? { job_id: 'job-1', status: 'failed', usage: {}, documents: [{ filename: 'page-1.jpg', status: 'failed', error: { code: 'DOCUMENT_UNREADABLE', message: 'x', retryable: false } }] } : { job_id: 'job-1', status: 'completed', usage: { pages_total: 1, pages_processed: 1 }, documents: [] });
    if (path === '/doc-ai/v1/job/job-1/results') return send(200, { type: 'digitise', job_id: 'job-1', status: 'completed', documents: [{ filename: 'page-1.jpg', pages: [{ page_num: 1, blocks: [{ text: '4 चममच घी डाल कर भूनो।', reading_order: 2 }, { text: '<p>गाजर 1 किलो, कद्दूकस करो। दूध 1 लीटर। चीनी अंदाज़ से।</p>', reading_order: 1 }] }] }] });

    if (path === '/outbounds/v1/orgs/org/workspaces/ws/outbounds') {
      const a = json.app_config;
      if (a.app_id !== 'app' || !Number.isInteger(a.app_version) || !a.connection_config.connection_id || !a.connection_config.agent_phone_number || !/^\+91\d{10}$/.test(json.user_config.user_phone_number) || Object.values(a.agent_variables).some((v) => typeof v !== 'string')) return bad('outbound');
      const attempt_id = `attempt-${state.attempts.length + 1}`;
      state.attempts.push({ attempt_id, call_id: a.agent_variables.call_id, webhook: json.webhook_config, opening: a.app_overrides.initial_bot_message });
      return send(200, { attempt_id });
    }
    if (path === '/app-runtime/orgs/org/workspaces/ws/apps/app/url') return send(200, { url: 'wss://example.invalid/line', reference_id: 'ref-1' });
    const base = '/analytics/v1/org/ws/app/';
    if (path === `${base}attempts` || path === `${base}interactions`) {
      if (!url.searchParams.get('start_datetime') || !url.searchParams.get('end_datetime')) return bad('dates');
      return send(200, { items: path.endsWith('attempts') ? state.attempts : state.interactions, total: 0, limit: 100, offset: 0 });
    }
    if (path.startsWith(`${base}transcripts/`)) return send(200, { interaction_id: 'x', messages: state.transcripts[path.slice(base.length + 12)] ?? [] });
    if (path.startsWith(`${base}recordings/`)) { res.writeHead(200, { 'content-type': 'audio/wav' }); return res.end(callWav()); }
    log.push({ problem: `unknown ${req.method} ${path}` });
    send(404, { error: { code: 'not_found', message: path } });
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
