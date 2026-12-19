/** Weight entry parsing and the trend chart's geometry. Pure. */

import { daysBetween, type LocalDay, type WeightEntry } from '@scc/core';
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

/** Points in pixels within width x height (no padding), y growing downward. Undefined without a weigh-in in the interval. */
export function chartModel(
  weights: readonly Pick<WeightEntry, 'day' | 'kg'>[],
  interval: { readonly from: LocalDay; readonly to: LocalDay },
  fit: { readonly startKg: number; readonly endKg: number } | undefined,
  width: number,
  height: number,
): ChartModel | undefined {
  const { from, to } = interval;
  const w = weights.filter((p) => p.day >= from && p.day <= to);
  if (w.length === 0) return undefined;
  const all = [...w.map((p) => p.kg), ...(fit ? [fit.startKg, fit.endKg] : [])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = Math.max(0.5, (hi - lo) * 0.1);
  const minKg = lo - pad;
  const maxKg = hi + pad;
  const span = Math.max(1, daysBetween(from, to));
  const at = (day: LocalDay, kg: number): ChartPoint => ({ x: (daysBetween(from, day) / span) * width, y: height - ((kg - minKg) / (maxKg - minKg)) * height });
  const line = fit ? [{ from: at(from, fit.startKg), to: at(to, fit.endKg) }] : [];
  return { dots: w.map((p) => at(p.day, p.kg)), line, minKg, maxKg, from, to };
}
