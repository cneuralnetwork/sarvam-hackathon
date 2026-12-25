import { getCall, setLive } from '@/lib/server/calls';
import { Oops, route } from '@/lib/server/http';
import { browserLine, explain } from '@/lib/server/sarvam';

/** Sarvam's browser SDK asks here for its line, so the key never leaves the server.
    The call ID is a secret 144-bit value, and opens one call for a few minutes. */
export const GET = route<{ call: string; path: string[] }>(async (_, { call, path }) => {
  const c = await getCall(call);
  if (path.at(-1) !== 'url' || c.route !== 'browser' || c.ended || !['ringing', 'live'].includes(c.status) || Date.now() - +new Date(c.created) > 30 * 60_000) throw new Oops('This call is over.', 410);
  const line = await browserLine().catch((e) => { throw explain(e); });
  await setLive(call);
  return line;
});
