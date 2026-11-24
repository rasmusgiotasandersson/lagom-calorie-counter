/**
 * The overall score: one number per model that weighs every kind of metric by how much it matters to the app. Each
 * metric becomes a 0-100 score (100 = best possible here), and the overall score is their weighted average. Weights
 * and scales live only here; both results.md and the technical report print them next to the table. Pure.
 */

import type { ModelScore } from './scoring';

export interface Component {
  readonly key: string;
  /** Column heading. */
  readonly label: string;
  /** Share of the overall score; the weights add up to 1. */
  readonly weight: number;
  /** The metric it scores, in words. */
  readonly metric: string;
  /** How the metric becomes 0-100, in words. */
  readonly scale: string;
  /** Why it matters for the app, and why this weight. */
  readonly why: string;
  readonly value: (s: ModelScore) => number;
  /** 0-100 from this model's value and every model's values. */
  readonly score: (v: number, all: readonly number[]) => number;
}

/** A score that cannot be computed (no data) counts as 0. */
const clamp = (x: number): number => (Number.isFinite(x) ? Math.max(0, Math.min(100, x)) : 0);
/** The best value: the smallest above 0 (a 0 means not measured, e.g. a provider that reports no cost). */
const best = (all: readonly number[]): number => Math.min(...all.filter((x) => x > 0));
/** Lower is better: the best model scores 100, one twice as bad scores 50. */
const relativeToBest = (v: number, all: readonly number[]): number => (v > 0 ? clamp((100 * best(all)) / v) : v === 0 ? 100 : 0);

export const COMPONENTS: readonly Component[] = [
  {
    key: 'meal', label: 'Per-meal accuracy', weight: 0.35, metric: 'kcal MAPE',
    scale: 'Relative to the best model: 100 for the lowest MAPE, 50 for twice that.',
    why: 'What the user sees on every meal they log; the main purpose of the model.',
    value: (s) => s.kcal.mape, score: relativeToBest,
  },
  {
    key: 'week', label: 'Weekly accuracy', weight: 0.25, metric: 'Weekly kcal error with the gram factor, as in the app (mean)',
    scale: 'Relative to the best model, as above.',
    why: 'What the calorie target depends on until calibration against weight takes over.',
    value: (s) => s.kcal.app.weekly.mean, score: relativeToBest,
  },
  {
    key: 'cost', label: 'Cost', weight: 0.15, metric: 'Cost per 1,000 photos',
    scale: 'On a tenfold scale from the cheapest model: 100 for the cheapest, 50 at 10 times its price, 0 at 100 times.',
    why: 'Paid on every photo, by the user (own key) or by the hosted service.',
    value: (s) => s.reliability.costPer1000Usd,
    score: (v, all) => (v > 0 ? clamp(100 * (1 - Math.log10(v / best(all)) / 2)) : 100),
  },
  {
    key: 'steady', label: 'Consistency', weight: 0.1, metric: 'Mass CV over views',
    scale: 'Relative to the best model, as above.',
    why: 'The same plate should get the same estimate whatever the camera angle.',
    value: (s) => s.consistency.meanCvMass, score: relativeToBest,
  },
  {
    key: 'reliable', label: 'Reliability', weight: 0.1, metric: 'Share of photos failed or answered empty',
    scale: '100 with none; each 1% of photos lost costs 10 points.',
    why: 'A lost photo makes the user log the meal by hand.',
    value: (s) => (s.reliability.calls ? (s.reliability.failures + s.reliability.emptyResults) / s.reliability.calls : 1),
    score: (v) => clamp(100 - 1000 * v),
  },
  {
    key: 'speed', label: 'Speed', weight: 0.05, metric: 'Mean latency',
    scale: 'Relative to the fastest model, as above.',
    why: 'The user waits for the answer, but a few seconds is tolerable.',
    value: (s) => s.reliability.meanLatencyMs, score: relativeToBest,
  },
];

export interface Overall {
  readonly modelId: string;
  readonly overall: number;
  /** Component score by key. */
  readonly parts: ReadonlyMap<string, number>;
}

/** Overall scores, best first. */
export function overallScores(scores: readonly ModelScore[]): Overall[] {
  const values = COMPONENTS.map((c) => scores.map(c.value));
  return scores
    .map((s, i) => {
      const parts = new Map(COMPONENTS.map((c, j) => [c.key, c.score(values[j]![i]!, values[j]!)]));
      const overall = COMPONENTS.reduce((sum, c) => sum + c.weight * parts.get(c.key)!, 0);
      return { modelId: s.modelId, overall, parts };
    })
    .sort((a, b) => b.overall - a.overall);
}

/** The ranked table and, under it, how the score is made. `heading` may be empty. */
export function overallSection(heading: string, scores: readonly ModelScore[], highlight?: string): string {
  const ranked = overallScores(scores);
  const f0 = (x: number): string => x.toFixed(0);
  const head = ['#', 'Model', '**Overall score**', ...COMPONENTS.map((c) => `${c.label} (${f0(c.weight * 100)}%)`)];
  const rows = ranked.map((o, i) => {
    const id = o.modelId === highlight ? `**\`${o.modelId}\`**` : `\`${o.modelId}\``;
    return [String(i + 1), id, `**${o.overall.toFixed(1)}**`, ...COMPONENTS.map((c) => f0(o.parts.get(c.key)!))];
  });
  const table = [
    `| ${head.join(' | ')} |`,
    `|${head.map((_, i) => (i < 2 ? '---' : '---:')).join('|')}|`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');
  const how = [
    '| Part | Weight | Metric | How it becomes 0-100 | Why it counts |',
    '|---|---:|---|---|---|',
    ...COMPONENTS.map((c) => `| ${c.label} | ${f0(c.weight * 100)}% | ${c.metric} | ${c.scale} | ${c.why} |`),
  ].join('\n');
  return [
    ...(heading ? [heading, ''] : []),
    `Every model on one scale. Each kind of metric is turned into a score from 0 to 100 (100 = best), and the overall score is their weighted average, so it is also out of 100. The column headings give each part's weight. The scores are relative to these ${scores.length} models and this sample of dishes, and the weights are a judgment about what matters to the app; they are set in \`src/composite.ts\`.`,
    '',
    table,
    '',
    'How each part is scored:',
    '',
    how,
    '',
  ].join('\n');
}
