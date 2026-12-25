import { body, route, user } from '@/lib/server/http';
import { lookAtScan, saveScan, viewScan } from '@/lib/server/scans';

type P = { id: string };
export const GET = route<P>(async (_, { id }) => viewScan(await lookAtScan(await user(), id)));
export const POST = route<P>(async (req, { id }) => ({ recipe: await saveScan(await user(), id, (await body(req)).fixed ?? {}) }));
