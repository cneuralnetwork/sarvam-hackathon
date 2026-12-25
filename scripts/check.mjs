/* `npm run check`: says what is set up and what is missing. It never calls anyone. It uses one tiny model request. */
import { existsSync } from 'node:fs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const e = (k) => process.env[k]?.trim();
const say = (ok, text) => console.log(`${ok ? '✓' : '✗'} ${text}`);
const ask = async (url, init) => {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
    return { ok: r.ok, why: r.ok ? '' : `${r.status} ${(await r.text()).slice(0, 200)}` };
  } catch (x) {
    return { ok: false, why: x.message };
  }
};
const missing = (...k) => k.filter((x) => !e(x));

if (!e('SARVAM_API_KEY')) {
  say(false, 'No SARVAM_API_KEY in .env.local. The app will show sample recipes.');
  process.exit(1);
}
const main = await ask(`${e('SARVAM_API_URL') ?? 'https://api.sarvam.ai'}/v2/systemone`, {
  method: 'POST',
  headers: { 'api-subscription-key': e('SARVAM_API_KEY'), 'content-type': 'application/json' },
  body: JSON.stringify({ model: 'sarvam-prism', state: { said: 'namak' }, questions: { food: { type: 'noul', instructions: 'Is this about food?' } } }),
});
say(main.ok, main.ok ? 'The Sarvam key works' : `The Sarvam key was refused: ${main.why}`);

let agent = false;
const ids = missing('SARVAM_ORG_ID', 'SARVAM_WORKSPACE_ID', 'SARVAM_APP_ID');
if (ids.length) say(false, `Calls are off. Missing: ${ids.join(', ')}. See agent/README.md`);
else {
  const version = Number(e('SARVAM_APP_VERSION')) || 0;
  const q = new URLSearchParams({ interaction_type: 'call', ...(version ? { version: String(version) } : {}) });
  const r = await ask(`${e('SARVAM_APPS_URL') ?? 'https://apps.sarvam.ai/api'}/app-runtime/orgs/${e('SARVAM_ORG_ID')}/workspaces/${e('SARVAM_WORKSPACE_ID')}/apps/${e('SARVAM_APP_ID')}/url?${q}`, { headers: { 'X-API-Key': e('SARVAM_AGENT_KEY') ?? e('SARVAM_API_KEY') } });
  agent = r.ok;
  say(r.ok, r.ok ? 'The agent answers, so browser calls are ready' : `The agent didn’t answer: ${r.why}`);
  const phone = missing('SARVAM_APP_VERSION', 'SARVAM_CONNECTION_ID', 'SARVAM_AGENT_PHONE');
  if (phone.length) say(false, `Phone calls are off, calls happen in the browser. Missing: ${phone.join(', ')}`);
  else say(!!e('CALL_PHONES'), e('CALL_PHONES') ? 'Phone settings are filled in. Only a real call can prove them' : 'CALL_PHONES is empty, so no number can be rung');
}
const tools = !!e('AGENT_SECRET') && !!e('APP_URL')?.startsWith('https:');
say(tools, tools ? 'The agent can reach the app during calls, if APP_URL is online' : 'No AGENT_SECRET or https APP_URL. Calls still work, but answers arrive only after the call');
say(true, e('DATABASE_URL') ? 'Data goes to your Postgres database' : 'Data stays in .data/db on this computer');
process.exit(main.ok && (agent || ids.length) ? 0 : 1);
