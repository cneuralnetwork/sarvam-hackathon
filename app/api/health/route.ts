import { db } from '@/lib/server/db';
import { route } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export const GET = route(async () => {
  await db('select 1');
});
