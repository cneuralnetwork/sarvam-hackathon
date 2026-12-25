/** Talks to our own server. Failures carry a message written for the person. */
export async function api<T = any>(path: string, init: { method?: string; json?: unknown; body?: BodyInit; keepalive?: boolean } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? (init.json !== undefined || init.body ? 'POST' : 'GET'),
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
      headers: init.json !== undefined ? { 'content-type': 'application/json' } : undefined,
      keepalive: init.keepalive,
    });
  } catch {
    throw new Error('No internet. Try again when you’re back online.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? 'Something went wrong. Try again.');
  return data as T;
}
