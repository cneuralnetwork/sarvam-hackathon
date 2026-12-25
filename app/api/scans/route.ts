import { isLanguage } from '@/lib/languages';
import { Oops, route, sameSite, user } from '@/lib/server/http';
import { startScan, viewScan } from '@/lib/server/scans';

export const POST = route(async (req) => {
  sameSite(req);
  const me = await user();
  if (Number(req.headers.get('content-length')) > 42_000_000) throw new Oops('Those photos are too big.', 413);
  const form = await req.formData().catch(() => { throw new Oops('We couldn’t read those photos.'); });
  const language = form.get('language');
  return viewScan(await startScan(me, form.getAll('photo').filter((x): x is File => x instanceof File), isLanguage(language) ? language : 'हिन्दी'));
});
