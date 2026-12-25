/** Sends audio. iPhones refuse to play it unless the server can send part of a file. */
export function sound(req: Request, audio: Buffer, mime: string) {
  const headers: Record<string, string> = { 'content-type': mime, 'accept-ranges': 'bytes', 'cache-control': 'private, no-store' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (!m || (!m[1] && !m[2])) return new Response(new Uint8Array(audio), { headers });
  const start = m[1] ? Number(m[1]) : Math.max(0, audio.length - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), audio.length - 1) : audio.length - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${audio.length}` } });
  return new Response(new Uint8Array(audio.subarray(start, end + 1)), { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${audio.length}` } });
}
