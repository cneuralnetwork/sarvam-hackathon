import { route, user } from '@/lib/server/http';
import { sound } from '@/lib/server/sound';
import { clip } from '@/lib/server/voice';

/** Mom's real voice, saying one thing. */
export const GET = route<{ id: string }>(async (req, { id }) => sound(req, await clip(await user(), id), 'audio/wav'));
