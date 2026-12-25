/* Runs the built app against a stand-in for Sarvam. `npm test` builds first. No key, no credits, nobody is called. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { log, startMock, state } from './mock-sarvam.mjs';

const PORT = Number(process.env.TEST_PORT) || 4310;
const MOCK = PORT + 1;
const URL_ = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'andaaz-'));
let app, mock, output = '';

const person = () => {
  let cookie = '';
  return async (path, { method, json, body, headers = {} } = {}) => {
    const res = await fetch(URL_ + path, { method: method ?? (json || body ? 'POST' : 'GET'), body: json ? JSON.stringify(json) : body, headers: { ...(cookie ? { cookie } : {}), ...headers } });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') ?? '';
    return { status: res.status, headers: res.headers, data: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  };
};
const until = async (fn, what, ms = 45_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 400))) {
    const v = await fn();
    if (v) return v;
  }
  assert.fail(`Timed out waiting for ${what}\n${output.slice(-3000)}`);
};
const me = person();
const MOM = { name: 'Mummy', phone: '9000000001', language: 'हिन्दी', hours: '5 to 8 pm' };
const YES = { call: true, record: true, voice: false };
const facts = async (id) => Object.fromEntries((await me('/api/state')).data.recipes.find((r) => r.id === id).facts.map((f) => [f.id, f]));

before(async () => {
  mock = await startMock(MOCK);
  app = spawn('node_modules/.bin/next', ['start', '-p', String(PORT), '-H', '127.0.0.1'], {
    env: {
      ...process.env, NODE_OPTIONS: `--import ${join(process.cwd(), 'test/clock.mjs').replaceAll(' ', '%20').replace(/^/, 'file://')}`,
      SARVAM_API_KEY: 'test-key', SARVAM_AGENT_KEY: 'test-agent-key', SARVAM_API_URL: `http://127.0.0.1:${MOCK}`, SARVAM_APPS_URL: `http://127.0.0.1:${MOCK}`,
      SARVAM_ORG_ID: 'org', SARVAM_WORKSPACE_ID: 'ws', SARVAM_APP_ID: 'app', SARVAM_APP_VERSION: '3', SARVAM_CONNECTION_ID: 'conn', SARVAM_AGENT_PHONE: '+918000000000',
      CALL_PHONES: '+91 90000 00001', AGENT_SECRET: 'test-secret', APP_URL: 'https://andaaz.test', DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', DATA_DIR: join(dir, 'db'), SARVAM_SPEAKER: '',
    },
  });
  for (const s of [app.stdout, app.stderr]) s.on('data', (d) => (output += d));
  await until(() => fetch(`${URL_}/api/health`).then((r) => r.ok, () => false), 'the app to start');
});
after(() => {
  app?.kill();
  mock?.close();
  rmSync(dir, { recursive: true, force: true });
});

test('a first visit is told what this server can do', async () => {
  const { data } = await me('/api/state');
  assert.deepEqual(data, { live: { calls: 'phone' }, signedIn: false, mom: null, recipes: [], callbacks: [] });
});

test('nobody is called without her yes, outside her hours, or off the list', async () => {
  assert.equal((await me('/api/calls', { json: { mode: 'capture', dish: 'Bhindi' } })).status, 401);
  assert.equal((await me('/api/mom', { method: 'PUT', json: { name: 'Mummy', phone: '123' } })).status, 400);
  assert.equal((await me('/api/mom', { method: 'PUT', json: MOM })).status, 200);
  assert.equal((await me('/api/calls', { json: { mode: 'capture', dish: 'Bhindi' } })).status, 403);
  await me('/api/mom', { method: 'PUT', json: { consent: YES, hours: '11 am to 1 pm' } });
  assert.match((await me('/api/calls', { json: { mode: 'capture', dish: 'Bhindi' } })).data.error, /picked 11 am/);
  await me('/api/mom', { method: 'PUT', json: { hours: '5 to 8 pm', phone: '9000000002' } });
  assert.match((await me('/api/calls', { json: { mode: 'capture', dish: 'Bhindi' } })).data.error, /CALL_PHONES/);
  await me('/api/mom', { method: 'PUT', json: { phone: '9000000001' } });
  assert.equal(state.attempts.length, 0);
});

let bhindi;
test('a phone call becomes a recipe made only of her own words', async () => {
  const call = (await me('/api/calls', { json: { mode: 'capture', dish: 'Bhindi' } })).data;
  assert.equal(call.status, 'ringing');
  assert.equal((await me('/api/calls', { json: { mode: 'capture', dish: 'Bhindi' } })).data.id, call.id, 'a second tap must not ring twice');
  assert.equal(state.attempts.length, 1);
  assert.match(state.attempts[0].opening, /एआई/);
  assert.match(state.attempts[0].opening, /रिकॉर्ड/);

  const tool = (name, json, secret = 'test-secret') => me(`/api/agent/${name}`, { json: { call_id: call.id, ...json }, headers: { authorization: `Bearer ${secret}` } });
  assert.equal((await tool('start', {}, 'wrong')).status, 401);
  assert.equal((await tool('start', {})).status, 200);
  assert.equal((await me(`/api/calls/${call.id}`)).data.status, 'live');
  assert.deepEqual((await tool('questions', { transcript: 'MOTHER: ...' })).data.questions, ['Namak kitna aunty?']);

  state.transcripts['20261225/one'] = [
    ['assistant', 'नमस्ते आंटी, क्या मैं रिकॉर्ड कर सकता हूँ?'], ['user', 'हाँ बेटा, पूछो।'], ['user', 'चार लोगों के लिए दो बड़े प्याज़ काट लो।'], ['assistant', 'तेल कितना? और आधी कटोरी पानी?'],
    ['user', 'बड़े वाले तीन चम्मच तेल।'], ['user', 'नमक थोड़ा सा, अमचूर डालो।'], ['assistant', 'कैसे पता चलेगा?'], ['user', 'जब किनारे करारे हो जाएँ।'],
  ].map(([role, content], turn_id) => ({ turn_id, role, content, language_name: 'Hindi' }));
  const hook = { attempt_id: 'attempt-1', status: 'connected', interaction_id: '20261225/one', final_agent_variables: { recording_ok: 'yes' }, webhook_config: state.attempts[0].webhook };
  assert.equal((await me('/api/agent/result', { json: { ...hook, webhook_config: { metadata: { call_id: call.id, check: 'forged' } } } })).status, 401);
  await Promise.all([1, 2, 3].map(() => me('/api/agent/result', { json: hook })));

  const done = await until(async () => { const { data } = await me(`/api/calls/${call.id}`); return ['done', 'failed', 'empty'].includes(data.status) && data; }, 'the recipe');
  assert.equal(done.status, 'done', done.error);
  bhindi = done.result.recipe;
  assert.equal((await me('/api/state')).data.recipes.length, 1, 'a repeated webhook must not make a second recipe');

  const f = await facts(bhindi);
  assert.deepEqual([f.pyaaz.status, f.pyaaz.qty, f.tel.qty], ['confirmed', 2, 3]);
  assert.equal(f.namak.status, 'vague');
  assert.deepEqual([f.haldi.status, f.haldi.qty], ['missing', undefined], 'an invented quote must be thrown away');
  assert.deepEqual([f.paani.status, f.paani.qty], ['missing', undefined], 'the agent’s words are not hers');
  assert.deepEqual([f.amchur.status, f.amchur.qty], ['vague', undefined], 'a doubtful number must be dropped');
  const r = (await me('/api/state')).data.recipes[0];
  assert.equal(r.servings, 4);
  assert.equal(r.facts[0].id, 'namak', 'the most important question comes first');
  assert.deepEqual(r.steps.map((s) => s.text), ['Pyaaz kaato', 'Bhindi bhuno'], 'a step she never gave is left out');
  assert.equal(r.steps[0].minutes, undefined, 'a time she never gave is left out');
});

test('her recording is cut to the moment she said it', async () => {
  const f = await until(async () => { const x = await facts(bhindi); return x.pyaaz.source.clip && x; }, 'the clips');
  assert.match(f.tel.source.label, /, 0:1[34]$/);
  const { status, data } = await me(`/api/clips/${f.tel.source.clip}`);
  assert.equal(status, 200);
  const seconds = (data.length - 44) / 2 / data.readUInt32LE(24);
  assert.ok(seconds > 2.5 && seconds < 4.5, `clip is ${seconds} s`);
  const part = await me(`/api/clips/${f.tel.source.clip}`, { headers: { range: 'bytes=0-9' } });
  assert.deepEqual([part.status, part.data.length], [206, 10]);
  const stranger = person();
  assert.equal((await stranger(`/api/clips/${f.tel.source.clip}`)).status, 401);
});

test('a second call fills the gaps, and "andaaz se" stays "andaaz se"', async () => {
  const call = (await me('/api/calls', { json: { mode: 'fill', recipe: bhindi } })).data;
  assert.ok(call.questions.length >= 3);
  const saved = await me('/api/agent/answer', { json: { call_id: call.id, question_id: `[${bhindi}/namak]`, her_words: 'एक छोटा चम्मच नमक' }, headers: { authorization: 'Bearer test-secret' } });
  assert.equal(saved.data.saved, true);
  assert.equal((await me(`/api/calls/${call.id}`)).data.lines[1].text, 'एक छोटा चम्मच नमक');
  state.transcripts['20261225/two'] = [['assistant', 'नमक कितना?'], ['user', 'एक छोटा चम्मच नमक।'], ['assistant', 'हल्दी? नौ कटोरी पानी?'], ['user', 'बस अंदाज़ से। कटोरी माने दस चम्मच।']].map(([role, content], turn_id) => ({ turn_id, role, content, language_name: 'Hindi' }));
  // No webhook this time: the app has to find the call by itself.
  Object.assign(state.attempts[1], { interaction_id: '20261225/two', end_datetime: '2026-12-25T12:00:00', connectivity_status: 'connected', agent_variables: { recording_ok: 'no' } });
  const done = await until(async () => { const { data } = await me(`/api/calls/${call.id}`); return ['done', 'failed', 'empty'].includes(data.status) && data; }, 'the answers');
  assert.equal(done.status, 'done', done.error);
  assert.deepEqual(done.result.got.sort(), [`${bhindi}/haldi`, `${bhindi}/namak`]);
  const f = await facts(bhindi);
  assert.deepEqual([f.namak.status, f.namak.qty, f.namak.unit], ['confirmed', 1, 'chai chammach']);
  assert.deepEqual([f.haldi.status, f.haldi.qty, f.haldi.dismissed], ['vague', undefined, true]);
  assert.equal(f.paani.status, 'missing', 'the agent’s number must not become hers');
  assert.equal(f.namak.source.silent, true, 'she said no to recording this call');
  assert.equal((await me('/api/state')).data.mom.units.find((u) => u.id === 'katori').value, '10 tbsp');
});

test('no answer is reported, and she can be called later', async () => {
  const call = (await me('/api/calls', { json: { mode: 'fill', recipe: bhindi } })).data;
  await me('/api/agent/result', { json: { attempt_id: 'attempt-3', status: 'no_answer', interaction_id: null, webhook_config: state.attempts[2].webhook } });
  assert.equal((await me(`/api/calls/${call.id}`)).data.status, 'missed');
  assert.equal((await me('/api/calls/later', { json: { mode: 'fill', recipe: bhindi } })).data.when, 'Today at 7 pm');
  assert.deepEqual((await me('/api/state')).data.callbacks, [{ recipe: 'Bhindi', when: 'Today at 7 pm' }]);
});

test('Cook Mode understands, and refuses to guess', async () => {
  const ask = async (text) => (await me(`/api/hear?recipe=${bhindi}&step=1`, { json: { text } })).data;
  assert.deepEqual(await ask('kitna namak'), { said: 'kitna namak', intent: 'question', fact: 'namak' });
  assert.equal((await ask('अगला')).intent, 'next');
  assert.equal((await ask('did you see the cricket')).intent, 'ignore');
  assert.equal((await ask('oven ka temperature?')).fact, null);
  assert.equal((await me(`/api/say?recipe=${bhindi}&step=1`)).data.toString(), 'app:प्याज़ काटो');
  await me(`/api/recipes/${bhindi}`, { method: 'PATCH', json: { cookFor: 8 } });
  assert.equal((await me(`/api/say?recipe=${bhindi}&fact=namak`)).data.toString(), 'app:2 छोटा चम्मच');
  assert.equal((await me(`/api/say?recipe=${bhindi}&fact=paani`)).status, 404, 'a missing amount is never spoken');
});

test('her voice is copied only with her yes, and really deleted', async () => {
  assert.equal((await me('/api/say?hello')).status, 403);
  await me('/api/mom', { method: 'PUT', json: { consent: { ...YES, voice: true }, voice: 'ready' } });
  assert.equal((await me('/api/state')).data.mom.voice, 'none', 'no copy exists yet');
  assert.match((await me('/api/say?hello')).data.toString(), /^mom:/);
  await me('/api/mom', { method: 'PUT', json: { voice: 'ready' } });
  assert.equal((await me(`/api/say?recipe=${bhindi}&step=1`)).data.toString(), 'mom:प्याज़ काटो');
  assert.equal(state.voices.size, 1);
  assert.ok(!JSON.stringify([...log.find((l) => l.path === '/voices/create').form.entries()].filter(([k]) => k !== 'file')).includes('Mummy'), 'her name stays here');
  const clip = (await facts(bhindi)).tel.source.clip;
  assert.equal((await me('/api/voice', { method: 'DELETE' })).data.complete, true);
  assert.equal(state.voices.size, 0);
  assert.equal((await me(`/api/clips/${clip}`)).status, 404);
  const f = await facts(bhindi);
  assert.deepEqual([f.tel.quote, f.tel.source.deleted, f.tel.source.clip], ['बड़े वाले तीन चम्मच तेल', true, undefined]);
  assert.match((await me(`/api/say?recipe=${bhindi}&step=1`)).data.toString(), /^app:/);
});

const JPEG = new Blob([Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(500)])], { type: 'image/jpeg' });
const photo = (b = JPEG) => { const f = new FormData(); f.append('photo', b, 'page.jpg'); f.set('language', 'हिन्दी'); return f; };
test('a notebook page becomes a recipe, with unclear words left for Mom', async () => {
  assert.equal((await me('/api/scans', { body: photo(new Blob(['<svg>'], { type: 'image/jpeg' })) })).status, 400);
  const { id } = (await me('/api/scans', { body: photo() })).data;
  const page = await until(async () => { const { data } = await me(`/api/scans/${id}`); return data.status !== 'reading' && data; }, 'the page');
  assert.deepEqual([page.status, page.name], ['check', 'Gajar halwa']);
  assert.equal(page.parts.map((p) => p.word ?? p).join(''), 'गाजर 1 किलो, कद्दूकस करो। दूध 1 लीटर। चीनी अंदाज़ से।\n4 चममच घी डाल कर भूनो।');
  assert.deepEqual(page.parts.filter((p) => p.word), [{ id: 'u1', word: 'चममच' }], 'a word that is not on the page is ignored');
  assert.equal((await person()(`/api/scans/${id}`)).status, 401);
  const { recipe } = (await me(`/api/scans/${id}`, { json: { fixed: {} } })).data;
  assert.equal((await me(`/api/scans/${id}`, { json: { fixed: {} } })).data.recipe, recipe, 'saving twice makes one recipe');
  const f = await facts(recipe);
  assert.deepEqual([f.gajar.status, f.doodh.status, f.ghee.status, f.cheeni.status, f.servings.status], ['confirmed', 'confirmed', 'unreadable', 'vague', 'missing']);
  state.parse = 'unreadable';
  const second = (await me('/api/scans', { body: photo() })).data;
  assert.deepEqual([(await me(`/api/scans/${second.id}`)).data.status, (await me(`/api/scans/${second.id}`)).data.blurry], ['blurry', 1]);
  state.parse = 'ok';
});

test('Mom can use her own link, with no account', async () => {
  const mom = person();
  const p = (await me('/api/links', { json: { kind: 'permission' } })).data.path.slice(3);
  assert.equal((await mom(`/api/m/${p}`)).data.kind, 'permission');
  await mom(`/api/m/${p}`, { json: { consent: { call: false, record: true, voice: false } } });
  assert.equal((await me('/api/calls', { json: { mode: 'fill', recipe: bhindi } })).status, 403, 'she said no to calls');

  const t = (await me('/api/links', { json: { mode: 'capture', dish: 'Kadhi' } })).data.path.slice(3);
  assert.equal((await mom('/api/m/not-a-link')).status, 404);
  assert.equal((await mom(`/api/m/${t}`)).data.dish, 'Kadhi');
  const { call, setup } = (await mom(`/api/m/${t}`, { json: { action: 'start', record: true } })).data;
  assert.equal(setup.user_identifier, call);
  assert.ok(!JSON.stringify(setup).includes('test-agent-key'));
  assert.equal((await mom(`/api/talk/${call}/orgs/org/workspaces/ws/apps/app/url`)).data.url, 'wss://example.invalid/line');
  assert.equal((await mom(`/api/talk/made-up/orgs/org/workspaces/ws/apps/app/url`)).status, 404);
  state.transcripts['20261225/three'] = state.transcripts['20261225/one'];
  state.interactions.push({ interaction_id: '20261225/three', user_identifier: call, end_datetime: '2026-12-25T12:00:00' });
  assert.equal((await mom(`/api/m/${t}`, { json: { action: 'end', call } })).status, 200);
  assert.equal((await mom(`/api/talk/${call}/orgs/org/workspaces/ws/apps/app/url`)).status, 410);
  // Nobody is watching this one. The server's own clock must finish it.
  await until(async () => (await me('/api/state')).data.recipes.some((r) => r.id === 'kadhi'), 'the link’s recipe');
});

test('families can’t see each other, and other websites can’t act for them', async () => {
  const other = person();
  await other('/api/mom', { method: 'PUT', json: MOM });
  assert.deepEqual((await other('/api/state')).data.recipes, []);
  assert.equal((await other(`/api/recipes/${bhindi}`, { method: 'DELETE' })).status, 200);
  assert.ok((await facts(bhindi)).tel);
  assert.equal((await me('/api/mom', { method: 'PUT', json: { name: 'X' }, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await me('/api/account', { method: 'DELETE', headers: { origin: 'https://evil.example' } })).status, 403);
});

test('a code moves the account to another phone, once', async () => {
  const { code } = (await me('/api/code', { method: 'POST' })).data;
  const phone = person();
  assert.equal((await phone('/api/sign-in', { json: { code: 'AAAAAAAA' } })).status, 401);
  assert.equal((await phone('/api/sign-in', { json: { code } })).status, 200);
  assert.ok((await phone('/api/state')).data.recipes.length >= 2);
  assert.equal((await person()('/api/sign-in', { json: { code } })).status, 401);
});

test('deleting the account deletes her copied voice first', async () => {
  await me('/api/mom', { method: 'PUT', json: { consent: { ...YES, voice: true } } });
  await until(async () => (await me('/api/say?hello')).status === 200, 'a new voice sample');
  assert.equal(state.voices.size, 1);
  state.deleteFails = 3;
  assert.equal((await me('/api/account', { method: 'DELETE' })).status, 502, 'it must not claim success');
  assert.equal((await me('/api/account', { method: 'DELETE' })).status, 200);
  assert.equal(state.voices.size, 0);
  assert.equal((await me('/api/state')).data.signedIn, false);
});

test('every request matched Sarvam’s documented shape', () => {
  assert.deepEqual(log.filter((l) => l.problem).map((l) => l.problem), []);
  assert.doesNotMatch(output, /test-key|test-agent-key/);
});
