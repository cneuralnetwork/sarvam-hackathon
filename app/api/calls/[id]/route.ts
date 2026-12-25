import { after } from 'next/server';
import { advance, browserSetup, getCall, hangUp, tryAgain, viewCall } from '@/lib/server/calls';
import { body, Oops, route, user } from '@/lib/server/http';

type P = { id: string };
export const GET = route<P>(async (_, { id }) => {
  const me = await user();
  const call = await getCall(id, me);
  // Reading her answers can take a minute, so it happens after this reply.
  after(() => advance(id));
  return viewCall(call);
});
export const POST = route<P>(async (req, { id }) => {
  const [me, { action }] = [await user(), await body(req)];
  const call = await getCall(id, me);
  if (action === 'setup') {
    if (call.route !== 'browser' || call.status !== 'ringing') throw new Oops('This call is already over.', 409);
    return browserSetup(call);
  }
  if (action === 'end') await hangUp(id);
  else if (action === 'retry') await tryAgain(id);
  else throw new Oops('We don’t know how to do that.');
  after(() => advance(id));
});
