import { deleteHerVoice } from '@/lib/server/family';
import { route, sameSite, user } from '@/lib/server/http';

export const DELETE = route(async (req) => {
  sameSite(req);
  return { complete: await deleteHerVoice(await user()) };
});
