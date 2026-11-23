import { describe, expect, it } from 'vitest';
import type { RecognitionRequest, RecognitionResult, VisionModel } from '@scc/core';
import { OpenRouterModel, ProviderError } from '@scc/providers';
import { orderJobs, runBenchmark, type Job, type ResultStore, type RunDeps, type StoredResult } from '../src/runner';

const jobs = (models: string[], dishes: string[], views: Job['view'][] = ['overhead']): Job[] =>
  dishes.flatMap((dishId) => views.flatMap((view) => models.map((modelId) => ({ modelId, dishId, view, imagePath: `${dishId}/${view}` }))));

function memStore(seed: StoredResult[] = []) {
  const map = new Map<string, StoredResult>(seed.map((r) => [`${r.modelId}|${r.dishId}|${r.view}`, r]));
  const key = (j: Pick<Job, 'modelId' | 'dishId' | 'view'>) => `${j.modelId}|${j.dishId}|${j.view}`;
  const store: ResultStore = {
    hasOk: async (j) => map.get(key(j))?.ok === true,
    save: async (r) => void map.set(key(r), r),
  };
  return { store, map };
}

const fakeModel = (modelId: string, cost: number | undefined, calls: string[]): VisionModel => ({
  modelId,
  async recognize(_req: RecognitionRequest): Promise<RecognitionResult> {
    calls.push(modelId);
    return {
      items: [{ name: 'rice', grams: 100, confidence: 0.9, kind: 'primitive' }],
      modelId,
      usage: { inputTokens: 1000, outputTokens: 100, ...(cost !== undefined ? { costUsd: cost } : {}) },
    };
  },
});

const baseDeps = (over: Partial<RunDeps> & Pick<RunDeps, 'store' | 'makeModel'>): RunDeps => ({
  loadImage: async () => ({ base64: 'AAAA', mimeType: 'image/png' }),
  estimateCallUsd: () => undefined,
  locale: 'en',
  concurrency: 1,
  budgetUsd: 100,
  sleep: async () => {},
  ...over,
});

describe('runBenchmark', () => {
  it('does overhead images before side views', () => {
    const ordered = orderJobs(jobs(['m'], ['d1', 'd2'], ['A', 'overhead']));
    expect(ordered.map((j) => `${j.dishId}/${j.view}`)).toEqual(['d1/overhead', 'd2/overhead', 'd1/A', 'd2/A']);
  });

  it('stops cleanly before the call that could exceed the budget', async () => {
    const calls: string[] = [];
    const { store, map } = memStore();
    const summary = await runBenchmark(
      jobs(['m'], ['d1', 'd2', 'd3', 'd4', 'd5']),
      baseDeps({ store, budgetUsd: 0.1, makeModel: (id) => fakeModel(id, 0.04, calls) }),
    );
    // 0.04 + 0.04 = 0.08; a third call could reach 0.12 > 0.1
    expect(calls).toHaveLength(2);
    expect(summary).toMatchObject({ completed: 2, notStarted: 3, stoppedForBudget: true });
    expect(summary.spentUsd).toBeCloseTo(0.08);
    expect(map.size).toBe(2);
  });

  it('reserves in-flight cost, so concurrency cannot overshoot', async () => {
    const calls: string[] = [];
    const { store } = memStore();
    const summary = await runBenchmark(
      jobs(['m'], ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']),
      baseDeps({ store, budgetUsd: 0.1, concurrency: 6, estimateCallUsd: () => 0.04, makeModel: (id) => fakeModel(id, 0.04, calls) }),
    );
    expect(calls).toHaveLength(2);
    expect(summary.spentUsd).toBeLessThanOrEqual(0.1);
  });

  it('learns a model\'s real cost when the price list was too optimistic', async () => {
    const calls: string[] = [];
    const { store } = memStore();
    const summary = await runBenchmark(
      jobs(['m'], ['d1', 'd2', 'd3', 'd4']),
      baseDeps({ store, budgetUsd: 0.5, estimateCallUsd: () => 0.01, makeModel: (id) => fakeModel(id, 0.2, calls) }),
    );
    expect(calls).toHaveLength(2); // after 0.4 spent at 0.2/call, a third would exceed 0.5
    expect(summary.stoppedForBudget).toBe(true);
  });

  it('counts the estimate when the provider reports no cost', async () => {
    const calls: string[] = [];
    const { store, map } = memStore();
    const summary = await runBenchmark(
      jobs(['m'], ['d1', 'd2']),
      baseDeps({ store, estimateCallUsd: () => 0.03, makeModel: (id) => fakeModel(id, undefined, calls) }),
    );
    expect(summary.spentUsd).toBeCloseTo(0.06);
    expect([...map.values()].every((r) => r.costEstimated)).toBe(true);
  });

  it('skips stored successes, retries stored failures', async () => {
    const calls: string[] = [];
    const done: StoredResult = { modelId: 'm', dishId: 'd1', view: 'overhead', ok: true, latencyMs: 1, attempts: 1 };
    const failed: StoredResult = { modelId: 'm', dishId: 'd2', view: 'overhead', ok: false, latencyMs: 1, attempts: 1, error: 'x' };
    const { store, map } = memStore([done, failed]);
    const summary = await runBenchmark(jobs(['m'], ['d1', 'd2']), baseDeps({ store, makeModel: (id) => fakeModel(id, 0.01, calls) }));
    expect(summary).toMatchObject({ skipped: 1, completed: 1 });
    expect(calls).toHaveLength(1);
    expect(map.get('m|d2|overhead')!.ok).toBe(true);
  });

  it('retries transient errors, stores final failures, and does not retry parse errors', async () => {
    let n = 0;
    const flaky: VisionModel = {
      modelId: 'm',
      async recognize() {
        if (++n < 3) throw new ProviderError('OpenRouter 503', 503);
        return { items: [], modelId: 'm', usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 } };
      },
    };
    const bad: VisionModel = {
      modelId: 'bad',
      async recognize() {
        n++;
        throw new ProviderError('Model output was not valid JSON');
      },
    };
    const { store, map } = memStore();
    const s1 = await runBenchmark(jobs(['m'], ['d1']), baseDeps({ store, makeModel: () => flaky }));
    expect(s1.completed).toBe(1);
    expect(map.get('m|d1|overhead')!.attempts).toBe(3);

    n = 0;
    const s2 = await runBenchmark(jobs(['bad'], ['d1']), baseDeps({ store, makeModel: () => bad }));
    expect(s2.failed).toBe(1);
    expect(n).toBe(1);
    expect(map.get('bad|d1|overhead')).toMatchObject({ ok: false, error: 'Model output was not valid JSON' });
  });

  it('runs end to end through the real OpenRouterModel with an injected fetch', async () => {
    const seen: { url: string; body: any }[] = [];
    const fakeFetch = (async (url: string, init: { body: string; headers: Record<string, string> }) => {
      const body = JSON.parse(init.body);
      seen.push({ url, body });
      expect(init.headers.Authorization).toBe('Bearer test-key');
      return new Response(
        JSON.stringify({
          model: body.model,
          choices: [{ message: { content: JSON.stringify({ items: [{ name: 'White rice', grams: 150, confidence: 0.8, kind: 'primitive' }] }) } }],
          usage: { prompt_tokens: 1400, completion_tokens: 60, cost: 0.0007 },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const { store, map } = memStore();
    const summary = await runBenchmark(
      jobs(['x/one', 'y/two'], ['d1', 'd2'], ['overhead', 'A']),
      baseDeps({
        store,
        concurrency: 3,
        budgetUsd: 1,
        makeModel: (modelId) => new OpenRouterModel({ apiKey: 'test-key', modelId, fetch: fakeFetch }),
      }),
    );
    expect(summary).toMatchObject({ completed: 8, failed: 0, stoppedForBudget: false });
    expect(summary.spentUsd).toBeCloseTo(8 * 0.0007);
    expect(seen).toHaveLength(8);
    expect(seen[0]!.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(seen[0]!.body.messages[1].content[1].image_url.url).toBe('data:image/png;base64,AAAA');
    const r = map.get('x/one|d1|overhead')!;
    expect(r.items![0]).toMatchObject({ name: 'White rice', grams: 150 });
    expect(r.usage!.costUsd).toBe(0.0007);
  });
});
