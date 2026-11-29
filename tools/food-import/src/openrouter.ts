/** OpenRouter calls for the one-time build passes (translation, twins). The key is never printed. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** The OpenRouter key: env first, then the repo-root .env. */
export function loadApiKey(): string {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  const text = readFileSync(path.resolve(here, '../../../.env'), 'utf8');
  for (const raw of text.split(/\r?\n/)) {
    const m = /^(?:export\s+)?OPENROUTER_API_KEY\s*=\s*(.*)$/.exec(raw.trim());
    if (m) {
      const v = m[1]!.replace(/^(["'])(.*)\1$/, '$2').trim();
      if (v) return v;
    }
  }
  throw new Error('OPENROUTER_API_KEY not found in the environment or the root .env');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** POST with retries; returns the parsed body and what OpenRouter charged, failed attempts included. */
async function post<T>(key: string, endpoint: string, body: unknown, parse: (json: unknown) => T): Promise<{ value: T; cost: number }> {
  let paid = 0;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`https://openrouter.ai/api/v1/${endpoint}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { usage?: { cost?: number } };
      paid += json.usage?.cost ?? 0;
      return { value: parse(json), cost: paid };
    } catch (e) {
      // A rate limit (429) can last a minute or more; waits double up to two minutes.
      if (attempt >= 8) throw e;
      await sleep(Math.min(120_000, 1000 * 2 ** attempt));
    }
  }
}

/** One chat call answered as JSON matching `schema`; `extra` adds request fields, such as `reasoning`. */
export function chatJson<T>(key: string, model: string, system: string, user: string, name: string, schema: object, extra: object = {}): Promise<{ value: T; cost: number }> {
  const body = {
    ...extra,
    model,
    temperature: 0,
    usage: { include: true },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
  };
  return post(key, 'chat/completions', body, (json) => {
    const content = (json as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content ?? '';
    return JSON.parse(content) as T;
  });
}

/** Embedding vectors for texts, in order. */
export function embed(key: string, model: string, texts: readonly string[]): Promise<{ value: number[][]; cost: number }> {
  return post(key, 'embeddings', { model, input: texts }, (json) =>
    (json as { data: { index: number; embedding: number[] }[] }).data.sort((a, b) => a.index - b.index).map((d) => d.embedding),
  );
}
