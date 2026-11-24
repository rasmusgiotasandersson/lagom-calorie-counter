/** Weight entry parsing and the trend chart's geometry. Pure. */

import { addDays, daysBetween, type LocalDay, type WeightEntry } from '@scc/core';
import { parseDecimal } from './number';

export const MIN_KG = 25;
export const MAX_KG = 350;

/** Kilograms from typed text ("82,4" or "82.4"), or undefined when empty, not a number or outside 25..350. */
export function parseKg(text: string): number | undefined {
  const n = parseDecimal(text);
  return Number.isNaN(n) || n < MIN_KG || n > MAX_KG ? undefined : Math.round(n * 10) / 10;
}

export interface ChartPoint {
  readonly x: number;
  readonly y: number;
}
export interface ChartSegment {
  readonly from: ChartPoint;
  readonly to: ChartPoint;
}
export interface ChartModel {
  readonly dots: readonly ChartPoint[];
  readonly line: readonly ChartSegment[];
  readonly minKg: number;
  readonly maxKg: number;
  readonly from: LocalDay;
  readonly to: LocalDay;
}

/** Days shown at most; older ones are cut so the line stays a few dozen views. */
export const CHART_DAYS = 90;

/** Points in pixels within width x height (no padding), y growing downward. Undefined without any weigh-in. */
export function chartModel(
  weights: readonly Pick<WeightEntry, 'day' | 'kg'>[],
  trend: readonly { readonly day: LocalDay; readonly kg: number }[],
  today: LocalDay,
  width: number,
  height: number,
): ChartModel | undefined {
  if (weights.length === 0) return undefined;
  const firstWeigh = weights.reduce((a, w) => (w.day < a ? w.day : a), weights[0]!.day);
  const from = firstWeigh < addDays(today, -(CHART_DAYS - 1)) ? addDays(today, -(CHART_DAYS - 1)) : firstWeigh;
  const to = today;
  const w = weights.filter((p) => p.day >= from && p.day <= to);
  const t = trend.filter((p) => p.day >= from && p.day <= to);
  const all = [...w, ...t].map((p) => p.kg);
  if (all.length === 0) return undefined;
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = Math.max(0.5, (hi - lo) * 0.1);
  const minKg = lo - pad;
  const maxKg = hi + pad;
  const span = Math.max(1, daysBetween(from, to));
  const at = (day: LocalDay, kg: number): ChartPoint => ({ x: (daysBetween(from, day) / span) * width, y: height - ((kg - minKg) / (maxKg - minKg)) * height });
  const line = t.slice(1).map((p, i) => ({ from: at(t[i]!.day, t[i]!.kg), to: at(p.day, p.kg) }));
  return { dots: w.map((p) => at(p.day, p.kg)), line, minKg, maxKg, from, to };
}
