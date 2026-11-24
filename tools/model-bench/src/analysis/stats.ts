/** Small statistics helpers for the report. Pure and seeded. */

import { mean, mulberry32, quantile } from '../metrics';

export interface BoxStats {
  readonly n: number;
  readonly min: number;
  readonly q1: number;
  readonly median: number;
  readonly q3: number;
  readonly max: number;
  /** Most extreme values within 1.5 IQR of the box. */
  readonly whiskerLo: number;
  readonly whiskerHi: number;
  readonly mean: number;
}

export function boxStats(xs: readonly number[]): BoxStats {
  const v = xs.filter(Number.isFinite);
  if (v.length === 0) return { n: 0, min: NaN, q1: NaN, median: NaN, q3: NaN, max: NaN, whiskerLo: NaN, whiskerHi: NaN, mean: NaN };
  const q1 = quantile(v, 0.25);
  const q3 = quantile(v, 0.75);
  const iqr = q3 - q1;
  const inside = v.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
  return {
    n: v.length,
    min: Math.min(...v),
    q1,
    median: quantile(v, 0.5),
    q3,
    max: Math.max(...v),
    whiskerLo: Math.min(...inside),
    whiskerHi: Math.max(...inside),
    mean: mean(v),
  };
}

/** Bootstrap 95% interval of the mean (percentile method). */
export function bootstrapMeanCI(xs: readonly number[], samples = 4000, seed = 1): { lo: number; hi: number } {
  if (xs.length === 0) return { lo: NaN, hi: NaN };
  const rand = mulberry32(seed);
  const means: number[] = [];
  for (let s = 0; s < samples; s++) {
    let t = 0;
    for (let i = 0; i < xs.length; i++) t += xs[Math.floor(rand() * xs.length)]!;
    means.push(t / xs.length);
  }
  return { lo: quantile(means, 0.025), hi: quantile(means, 0.975) };
}

/**
 * Paired bootstrap of mean(a) - mean(b) over aligned samples: the 95% interval, and the share of draws in which
 * a's mean is lower (a is better when the quantity is an error).
 */
export function pairedBootstrapDiff(a: readonly number[], b: readonly number[], samples = 4000, seed = 1): { lo: number; hi: number; shareALower: number } {
  const n = Math.min(a.length, b.length);
  if (n === 0) return { lo: NaN, hi: NaN, shareALower: NaN };
  const rand = mulberry32(seed);
  const diffs: number[] = [];
  for (let s = 0; s < samples; s++) {
    let t = 0;
    for (let i = 0; i < n; i++) {
      const j = Math.floor(rand() * n);
      t += a[j]! - b[j]!;
    }
    diffs.push(t / n);
  }
  return { lo: quantile(diffs, 0.025), hi: quantile(diffs, 0.975), shareALower: diffs.filter((d) => d < 0).length / diffs.length };
}

/** Spearman rank correlation (average ranks for ties). */
export function spearman(xs: readonly number[], ys: readonly number[]): number {
  const rank = (v: readonly number[]): number[] => {
    const idx = v.map((x, i) => ({ x, i })).sort((p, q) => p.x - q.x);
    const r = new Array<number>(v.length);
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1]!.x === idx[i]!.x) j++;
      for (let k = i; k <= j; k++) r[idx[k]!.i] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs);
  const ry = rank(ys);
  const mx = mean(rx);
  const my = mean(ry);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < rx.length; i++) {
    sxy += (rx[i]! - mx) * (ry[i]! - my);
    sxx += (rx[i]! - mx) ** 2;
    syy += (ry[i]! - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}
