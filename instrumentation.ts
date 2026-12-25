/** The server's own clock: finishes calls nobody is watching, makes promised calls, and tidies up. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { live } = await import('./lib/server/env');
  if (!live()) return;
  const { tick } = await import('./lib/server/calls');
  const { forgetCopies } = await import('./lib/server/family');
  const { db } = await import('./lib/server/db');
  let busy = false;
  let n = 0;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await tick();
      if (n++ % 40 === 0) {
        await forgetCopies();
        await db('delete from links where expires < now()');
        await db('delete from codes where expires < now()');
        await db(`delete from scans where created < now() - interval '1 day'`);
        await db(`delete from usage where day < current_date - 7`);
      }
    } catch (e) {
      console.error('Background work failed, will try again:', e);
    } finally {
      busy = false;
    }
  };
  setInterval(run, 15_000).unref();
}
