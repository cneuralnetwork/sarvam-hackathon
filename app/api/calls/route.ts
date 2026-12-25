import { readTarget, startCall, viewCall } from '@/lib/server/calls';
import { body, route, user } from '@/lib/server/http';

export const POST = route(async (req) => viewCall(await startCall(await user(), readTarget(await body(req)))));
