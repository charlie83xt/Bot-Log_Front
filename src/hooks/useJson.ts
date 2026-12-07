import { useCallback, useEffect, useState } from 'react';

/** Fetches JSON from the server, optionally refreshing every `refreshMs`. */
export function useJson<T>(url: string, refreshMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (overrideUrl?: string) => {
    setLoading(true);
    try {
      const r = await fetch(overrideUrl || url);
      const body = await readJson(r);
      if (!r.ok) throw new Error(body?.error || `HTTP ${r.status}`);
      setData(body as T);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      if (!alive) return;
      await load();
    };
    void run();
    const timer = refreshMs ? setInterval(run, refreshMs) : undefined;
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [load, refreshMs]);

  return { data, error, loading, reload: load };
}

/** Reads a JSON reply; gives a clear message when the server sent a web page or an error instead. */
export async function readJson(r: Response): Promise<any> {
  const text = await r.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(r.ok ? 'the server sent a page instead of data' : `server error ${r.status}`);
  }
}
