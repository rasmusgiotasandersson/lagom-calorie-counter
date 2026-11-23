/**
 * The benchmark loop, with all I/O injected so it is testable with a fake model: job order, resumability, retries
 * and the budget stop.
 */

import type { VisionModel, RecognizedItem, TokenUsage } from '@scc/core';
import type { ViewName } from './manifest';

export interface Job {
  readonly modelId: string;
  readonly dishId: string;
  readonly view: ViewName;
  readonly imagePath: string;
}

export interface StoredResult {
  readonly modelId: string;
  readonly dishId: string;
  readonly view: ViewName;
  readonly ok: boolean;
  readonly items?: readonly RecognizedItem[];
  readonly usage?: TokenUsage;
  /** The model id the provider reported, which may differ from the one requested (aliases, routing). */
  readonly responseModelId?: string;
  readonly latencyMs: number;
  readonly attempts: number;
  readonly error?: string;
  readonly status?: number;
  /** True when the provider reported no cost and the run counted its own estimate against the budget. */
  readonly costEstimated?: boolean;
}

export interface ResultStore {
  /** True when a successful result is already stored (failed ones are retried). */
  hasOk(job: Job): Promise<boolean>;
  save(result: StoredResult): Promise<void>;
}

export interface RunDeps {
  makeModel(modelId: string): VisionModel;
  loadImage(path: string): Promise<{ base64: string; mimeType: 'image/jpeg' | 'image/png' }>;
  store: ResultStore;
  /** Estimated USD of one call for a model, from the public price list. */
  estimateCallUsd(modelId: string): number | undefined;
  locale: string;
  concurrency: number;
  budgetUsd: number;
  log?: (line: string) => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface RunSummary {
  readonly completed: number;
  readonly skipped: number;
  readonly failed: number;
  readonly notStarted: number;
  readonly spentUsd: number;
  readonly stoppedForBudget: boolean;
}

/** Reserve used for a model with neither a price estimate nor an observed cost yet. */
export const UNKNOWN_CALL_RESERVE_USD = 0.01;
const MAX_ATTEMPTS = 3;

/** Overhead shots first (every model gets coverage on the main metric), then the side views. Dish-major within each pass. */
export function orderJobs(jobs: readonly Job[]): Job[] {
  const pass = (j: Job) => (j.view === 'overhead' ? 0 : 1);
  return jobs
    .map((j, i) => ({ j, i }))
    .sort((a, b) => pass(a.j) - pass(b.j) || a.i - b.i)
    .map((x) => x.j);
}

const retryable = (e: unknown): boolean => {
  const status = (e as { status?: number }).status;
  if (status === undefined) return (e as Error).name !== 'ProviderError'; // network error or timeout; parse errors are final
  return status === 429 || status >= 500;
};

export async function runBenchmark(jobs: readonly Job[], deps: RunDeps): Promise<RunSummary> {
  const log = deps.log ?? (() => {});
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const queue = orderJobs(jobs);
  const models = new Map<string, VisionModel>();
  const observed = new Map<string, { sum: number; n: number }>();

  let next = 0;
  let spent = 0;
  let reserved = 0;
  let completed = 0;
  let skipped = 0;
  let failed = 0;
  let stopped = false;

  const reserveFor = (modelId: string): number => {
    const o = observed.get(modelId);
    const est = deps.estimateCallUsd(modelId);
    return Math.max(est ?? 0, o ? o.sum / o.n : 0) || UNKNOWN_CALL_RESERVE_USD;
  };

  async function runOne(job: Job, reserve: number): Promise<void> {
    let model = models.get(job.modelId);
    if (!model) models.set(job.modelId, (model = deps.makeModel(job.modelId)));
    const image = await deps.loadImage(job.imagePath);
    let result: StoredResult;
    for (let attempt = 1; ; attempt++) {
      const t0 = now();
      try {
        const r = await model.recognize({ image, locale: deps.locale, hints: [] });
        const latencyMs = now() - t0;
        const reported = r.usage.costUsd;
        result = {
          modelId: job.modelId,
          dishId: job.dishId,
          view: job.view,
          ok: true,
          items: r.items,
          usage: r.usage,
          responseModelId: r.modelId,
          latencyMs,
          attempts: attempt,
          ...(reported === undefined ? { costEstimated: true } : {}),
        };
        const cost = reported ?? reserve;
        spent += cost;
        const o = observed.get(job.modelId) ?? { sum: 0, n: 0 };
        observed.set(job.modelId, { sum: o.sum + cost, n: o.n + 1 });
        break;
      } catch (e) {
        if (attempt < MAX_ATTEMPTS && retryable(e)) {
          await sleep(1000 * 2 ** (attempt - 1));
          continue;
        }
        const status = (e as { status?: number }).status;
        result = {
          modelId: job.modelId,
          dishId: job.dishId,
          view: job.view,
          ok: false,
          latencyMs: now() - t0,
          attempts: attempt,
          error: e instanceof Error ? e.message : String(e),
          ...(status !== undefined ? { status } : {}),
        };
        break;
      }
    }
    await deps.store.save(result);
    if (result.ok) completed++;
    else failed++;
    log(
      `${result.ok ? 'ok  ' : 'FAIL'} ${job.modelId} ${job.dishId}/${job.view}  spent $${spent.toFixed(4)} / $${deps.budgetUsd.toFixed(2)}${result.ok ? '' : '  ' + result.error}`,
    );
  }

  async function worker(): Promise<void> {
    while (!stopped && next < queue.length) {
      const job = queue[next++]!;
      if (await deps.store.hasOk(job)) {
        skipped++;
        continue;
      }
      const reserve = reserveFor(job.modelId);
      // Check and reservation happen with no await between them, so concurrent workers cannot overshoot together.
      if (spent + reserved + reserve > deps.budgetUsd) {
        stopped = true;
        break;
      }
      reserved += reserve;
      try {
        await runOne(job, reserve);
      } finally {
        reserved -= reserve;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, deps.concurrency) }, worker));
  return {
    completed,
    skipped,
    failed,
    notStarted: queue.length - completed - skipped - failed,
    spentUsd: spent,
    stoppedForBudget: stopped,
  };
}
