import { callbacks } from '@/lib/server/calls';
import { live } from '@/lib/server/env';
import { mother, recipes } from '@/lib/server/family';
import { route, whoami } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
/** Everything the app shows. Without a Sarvam key it says so, and the app uses its samples. */
export const GET = route(async () => {
  const can = live();
  const id = can && (await whoami());
  if (!id) return { live: can, signedIn: false, mom: null, recipes: [], callbacks: [] };
  const [mom, all, later] = await Promise.all([mother(id), recipes(id), callbacks(id)]);
  return { live: can, signedIn: true, mom: mom?.mom ?? null, recipes: all, callbacks: later };
});
