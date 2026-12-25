import { callLater, readTarget } from '@/lib/server/calls';
import { body, route, user } from '@/lib/server/http';

/** "Tomorrow at 5 pm": the server rings her then, in her hours. */
export const POST = route(async (req) => callLater(await user(), readTarget(await body(req))));
