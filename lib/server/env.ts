/* Every setting the server reads. Nothing here ever reaches the browser. */
const get = (k: string) => process.env[k]?.trim() || undefined;

export const env = {
  key: () => get('SARVAM_API_KEY'),
  api: () => get('SARVAM_API_URL') ?? 'https://api.sarvam.ai',
  apps: () => get('SARVAM_APPS_URL') ?? 'https://apps.sarvam.ai/api',
  speaker: () => get('SARVAM_SPEAKER'),
  databaseUrl: () => get('DATABASE_URL'),
  dataDir: () => get('DATA_DIR') ?? '.data/db',
  appUrl: () => get('APP_URL')?.replace(/\/$/, ''),
  agentSecret: () => get('AGENT_SECRET'),
  /** Voice Agents has its own key page. The main key is used if no second one is set. */
  agent() {
    const [key, org, workspace, app] = [get('SARVAM_AGENT_KEY') ?? get('SARVAM_API_KEY'), get('SARVAM_ORG_ID'), get('SARVAM_WORKSPACE_ID'), get('SARVAM_APP_ID')];
    return key && org && workspace && app ? { key, org, workspace, app, version: Number(get('SARVAM_APP_VERSION')) || undefined } : null;
  },
  phone() {
    const [connection, number] = [get('SARVAM_CONNECTION_ID'), get('SARVAM_AGENT_PHONE')];
    return connection && number && env.agent()?.version ? { connection, number } : null;
  },
  /** Numbers we may ring. Empty means none, so a stranger can't use the app to dial people. */
  mayRing(phone: string) {
    const list = (get('CALL_PHONES') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    return list.includes('*') || list.some((x) => x.replace(/\D/g, '').slice(-10) === phone.slice(-10));
  },
};

export type Live = { calls: 'phone' | 'browser' | 'none' };
/** null: no key, so the app shows its sample recipes instead. */
export const live = (): Live | null => (env.key() ? { calls: !env.agent() ? 'none' : env.phone() ? 'phone' : 'browser' } : null);
