/** Fetching with a disk cache, bounded concurrency and retry. */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const BASE = 'https://dataportal.livsmedelsverket.se/livsmedel/api/v1';

export interface Fetcher {
  json<T>(urlPath: string): Promise<T>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createFetcher(opts: { cacheDir: string; refresh: boolean; retries?: number }): Fetcher {
  const retries = opts.retries ?? 5;

  async function fromNetwork(url: string): Promise<string> {
    for (let attempt = 0; ; attempt++) {
      let failure: Error;
      try {
        const res = await fetch(url, { headers: { accept: 'application/json' } });
        if (res.ok) return await res.text();
        failure = new Error(`HTTP ${res.status} for ${url}`);
        // 4xx other than 429 will not get better by retrying.
        if (res.status < 500 && res.status !== 429) throw Object.assign(failure, { fatal: true });
      } catch (e) {
        if ((e as { fatal?: boolean }).fatal) throw e;
        failure = e instanceof Error ? e : new Error(String(e));
      }
      if (attempt >= retries) throw failure;
      await sleep(500 * 2 ** attempt + Math.random() * 250);
    }
  }

  return {
    async json<T>(urlPath: string): Promise<T> {
      const file = path.join(opts.cacheDir, urlPath.replace(/[^A-Za-z0-9._-]+/g, '_') + '.json');
      if (!opts.refresh) {
        try {
          return JSON.parse(await readFile(file, 'utf8')) as T;
        } catch {
          // cache miss
        }
      }
      const text = await fromNetwork(BASE + urlPath);
      JSON.parse(text); // validate before caching
      await mkdir(opts.cacheDir, { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await writeFile(tmp, text);
      await rename(tmp, file);
      return JSON.parse(text) as T;
    },
  };
}

/** Run `fn` over `items` with at most `limit` in flight, preserving result order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i] as T, i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
