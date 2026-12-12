/**
 * The scatter of a person's weigh-ins around their trend, read from the weigh-ins alone (no intake, no filter): the
 * real weight is taken to be flat or changing in a straight line within a week, a line is fitted through each week's
 * morning weigh-ins, and what is left over is the scale's noise. Because it never looks at food, a misjudged intake
 * cannot pass for a noisy scale.
 *
 * A week is seven days from the first weigh-in, so the weekend rise in weight falls inside every window and counts as
 * noise, as the filter treats it. Windows with a change of diet inside them can show a step as noise, so the middle of
 * the weeks is used (the median), not their sum.
 */

import { daysBetween, type LocalDay } from './days';

export interface ScatterEstimate {
  /** Variance of a weigh-in around its week's line, kg squared. */
  readonly variance: number;
  /** Degrees of freedom behind it: weigh-ins used minus two for each week's line. */
  readonly dof: number;
}

const MIN_PER_WEEK = 4;

/** Median of a chi-squared variable on d degrees of freedom, divided by d (Wilson-Hilferty): a variance estimate's median sits below the truth by this factor. */
const medianRatio = (d: number): number => (1 - 2 / (9 * d)) ** 3;

function fitLine(xs: readonly number[], ys: readonly number[]): { residuals: number[] } {
  const n = xs.length;
  const mx = xs.reduce((a, x) => a + x, 0) / n;
  const my = ys.reduce((a, y) => a + y, 0) / n;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const slope = sxx === 0 ? 0 : xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / sxx;
  return { residuals: xs.map((x, i) => ys[i]! - (my + slope * (x - mx))) };
}

const median = (xs: readonly number[]): number => {
  const v = [...xs].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
};

/** Distance of each point from the Theil-Sen line (the median of the slopes between pairs), which one bad weigh-in cannot drag toward itself. */
function robustResiduals(xs: readonly number[], ys: readonly number[]): number[] {
  const slopes: number[] = [];
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) if (xs[j] !== xs[i]) slopes.push((ys[j]! - ys[i]!) / (xs[j]! - xs[i]!));
  const slope = slopes.length ? median(slopes) : 0;
  const intercept = median(ys.map((y, i) => y - slope * xs[i]!));
  return xs.map((x, i) => ys[i]! - (intercept + slope * x));
}

/**
 * @param grossError a weigh-in further than this from its line (kg) is a typo or another person, and is left out: set well above the scatter expected.
 */
export function estimateWeighInScatter(
  weighIns: readonly { readonly day: LocalDay; readonly kg: number; readonly morning: boolean }[],
  grossError: number,
): ScatterEstimate | undefined {
  const morning = weighIns.filter((w) => w.morning).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  if (!morning.length) return undefined;
  const first = morning[0]!.day;
  const weeks = new Map<number, { x: number; y: number }[]>();
  for (const w of morning) {
    const x = daysBetween(first, w.day);
    const k = Math.floor(x / 7);
    weeks.set(k, [...(weeks.get(k) ?? []), { x, y: w.kg }]);
  }
  const variances: number[] = [];
  let dof = 0;
  for (const points of weeks.values()) {
    if (points.length < MIN_PER_WEEK) continue;
    const far = robustResiduals(points.map((p) => p.x), points.map((p) => p.y));
    const used = points.filter((_, i) => Math.abs(far[i]!) <= grossError);
    if (used.length < MIN_PER_WEEK) continue;
    const fit = fitLine(used.map((p) => p.x), used.map((p) => p.y));
    const d = used.length - 2;
    variances.push(fit.residuals.reduce((a, r) => a + r * r, 0) / d / medianRatio(d));
    dof += d;
  }
  if (!variances.length) return undefined;
  return { variance: median(variances), dof };
}
