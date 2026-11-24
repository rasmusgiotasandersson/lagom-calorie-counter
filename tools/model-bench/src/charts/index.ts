/** Chart assembly: shapes the dataset into chart inputs and renders every SVG. Rendering lives in the sibling files. */

import { paretoFront, type Dataset, type ModelData } from '../analysis/dataset';
import { weeklyBarsChart, dotRangeChart } from './bars';
import { boxStripChart } from './boxstrip';
import { consistencyChart, type ConsistencyPanel } from './consistency';
import { modelColors, shortName } from './core';
import { median } from '../metrics';
import { multiplesChart } from './multiples';
import { overTimeChart } from './over-time';
import { scatterChart } from './scatter';

export const KCAL_ERR_DOMAIN = [-100, 300] as const;
export const MASS_ERR_DOMAIN = [-100, 200] as const;
export const CONSISTENCY_TOP = 4;

export interface ChartSet {
  readonly svgs: Readonly<Record<string, string>>;
  readonly colors: ReadonlyMap<string, string>;
}

const pctTick = (v: number): string => `${v > 0 ? '+' : ''}${v}%`;
const usd = (v: number): string => `$${v < 1 ? String(v) : v.toFixed(0)}`;

/** The gram factor is what the app applies: for mass its own factor, for energy the mass factor carried over. */
const weeklyOf = (m: ModelData, q: 'kcal' | 'mass') => (q === 'kcal' ? m.score.kcal.app.weekly : m.score.mass.weekly.corrected);

export function buildCharts(ds: Dataset, chosenId: string): ChartSet {
  const ms = ds.models;
  const colors = modelColors(ms.map((m) => m.modelId), chosenId);
  const col = (m: ModelData) => colors.get(m.modelId)!;
  const emph = (m: ModelData) => m.modelId === chosenId;
  const name = (m: ModelData, tag = true) => shortName(m.modelId) + (tag && emph(m) ? ' (chosen)' : '');
  const svgs: Record<string, string> = {};

  // 1. accuracy vs cost
  const pts = ms.map((m) => ({ id: m.modelId, x: m.score.reliability.costPer1000Usd, y: m.score.kcal.mape }));
  const front = paretoFront(pts).map((p) => p.id);
  svgs['cost-vs-accuracy'] = scatterChart({
    title: 'Accuracy against cost',
    subtitle: 'Lower left is better. Each point is one model on the same 80 dishes.',
    desc: 'Scatter of per-meal kcal MAPE against cost per 1,000 photos on a log axis, with the Pareto front highlighted.',
    xLabel: 'Cost per 1,000 photos (USD, log scale)',
    yLabel: 'Per-meal kcal error, MAPE (%)',
    points: ms.map((m) => ({ id: m.modelId, label: name(m), x: m.score.reliability.costPer1000Usd, y: m.score.kcal.mape, color: col(m), emphasis: emph(m) })),
    xLog: true,
    xDomain: [0.04, 10],
    xTicks: [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10],
    xFormat: usd,
    yDomain: [0, 140],
    yFormat: (v) => `${v}%`,
    front,
  });

  // 2. error distributions
  const errRows = (pick: (d: ModelData['dishes'][number]) => number) =>
    ms.map((m) => ({ label: name(m), color: col(m), emphasis: emph(m), values: m.dishes.filter((d) => d.usable).map(pick) }));
  svgs['kcal-error-distribution'] = boxStripChart({
    title: 'Per-dish kcal error, signed',
    subtitle: 'Models in ranking order. Left of zero: under-estimate. Each dot is one of the 80 dishes.',
    desc: 'Box and strip plot of signed percentage kcal error per dish for each model.',
    xLabel: 'Signed kcal error (% of true)',
    rows: errRows((d) => d.kcalErrPct),
    domain: KCAL_ERR_DOMAIN,
    refLine: 0,
    xFormat: pctTick,
  });
  svgs['mass-error-distribution'] = boxStripChart({
    title: 'Per-dish mass error, signed',
    subtitle: 'Models in ranking order. Left of zero: under-estimate. Each dot is one of the 80 dishes.',
    desc: 'Box and strip plot of signed percentage mass error per dish for each model.',
    xLabel: 'Signed mass error (% of true)',
    rows: errRows((d) => d.massErrPct),
    domain: MASS_ERR_DOMAIN,
    refLine: 0,
    xFormat: pctTick,
  });

  // 3. predicted vs true
  const panels = (q: 'mass' | 'kcal') =>
    ms.map((m) => ({
      label: name(m, false),
      sub: `slope ${m.score[q].sizeSlope.toFixed(2)}`,
      color: col(m),
      emphasis: emph(m),
      ratio: m.score[q].sumRatio,
      points: m.dishes.filter((d) => d.usable).map((d) => (q === 'mass' ? { truth: d.truthGrams, pred: d.predGrams } : { truth: d.truthKcal, pred: d.predKcal })),
    }));
  svgs['predicted-vs-true-mass'] = multiplesChart({
    title: 'Predicted against true mass',
    desc: 'Small multiples, one panel per model, of predicted against true dish mass on log-log axes.',
    xLabel: 'True mass (g, log scale)',
    yLabel: 'Predicted mass (g, log scale)',
    panels: panels('mass'),
    domain: [10, 1000],
    ticks: [10, 30, 100, 300, 1000],
  });
  svgs['predicted-vs-true-kcal'] = multiplesChart({
    title: 'Predicted against true energy',
    desc: 'Small multiples, one panel per model, of predicted against true dish kcal on log-log axes.',
    xLabel: 'True energy (kcal, log scale)',
    yLabel: 'Predicted energy (kcal, log scale)',
    panels: panels('kcal'),
    domain: [10, 3000],
    ticks: [10, 30, 100, 300, 1000, 3000],
  });

  // 4. correction
  const weekly = (q: 'mass' | 'kcal', title: string) =>
    weeklyBarsChart({
      title,
      subtitle: 'Nested bootstrap of one week (21 meals). Models in ranking order.',
      desc: `Grouped horizontal bars of the weekly ${q} error, raw and corrected, with 90th percentile whiskers, per model.`,
      xLabel: 'Error of the weekly total (% of true total)',
      correctedLabel: 'gram factor applied',
      rows: ms.map((m) => ({
        label: name(m),
        color: col(m),
        emphasis: emph(m),
        raw: { mean: m.score[q].weekly.raw.mean * 100, p90: m.score[q].weekly.raw.p90 * 100 },
        corrected: { mean: weeklyOf(m, q).mean * 100, p90: weeklyOf(m, q).p90 * 100 },
      })),
    });
  svgs['weekly-error-kcal'] = weekly('kcal', "Error of a week's energy total, raw and corrected");
  svgs['weekly-error-mass'] = weekly('mass', "Error of a week's mass total, raw and corrected");
  const chosen = ms.find(emph);
  if (chosen) {
    svgs['error-over-time'] = overTimeChart({
      title: 'Error of the running energy total over time',
      subtitle: `${shortName(chosen.modelId)}, three meals a day. Line: mean. Dashed: 90th percentile.`,
      desc: 'Line chart of the error of the running energy total against the length of the period, raw and with the gram factor applied, for the chosen model.',
      color: col(chosen),
      points: chosen.score.kcal.app.overTime,
    });
  }
  svgs['correction-factor'] = dotRangeChart({
    title: 'Gram correction factor and its stability',
    subtitle: 'Multiplier on predicted grams (sum of true / sum of predicted). Models in ranking order.',
    desc: "Dot and range chart of each model's gram correction factor with its bootstrap 5th to 95th percentile range.",
    xLabel: 'Correction factor (multiplier on predicted grams)',
    rows: ms.map((m) => ({ label: name(m), color: col(m), emphasis: emph(m), value: m.score.mass.correctionFactor, lo: m.score.mass.factorRange.lo, hi: m.score.mass.factorRange.hi })),
    ref: 1,
    domain: [0.6, 1.5],
  });

  // 5. consistency
  const panelsC: ConsistencyPanel[] = ms.slice(0, CONSISTENCY_TOP).map((m) => {
    const dishes = [...m.views].sort((a, b) => a.truthGrams - b.truthGrams || a.dishId.localeCompare(b.dishId));
    return {
      label: name(m),
      color: col(m),
      emphasis: emph(m),
      meanCv: m.score.consistency.meanCvMass,
      dishes: dishes.map((v) => ({
        truthLabel: String(Math.round(v.truthGrams)),
        overhead: v.grams.overhead !== undefined ? v.grams.overhead / v.truthGrams : undefined,
        sides: (['A', 'B', 'C', 'D'] as const).flatMap((k) => (v.grams[k] !== undefined ? [v.grams[k]! / v.truthGrams] : [])),
        cv: v.cvGrams,
      })),
    };
  });
  svgs['consistency'] = consistencyChart({
    title: 'Consistency across views of the same dish',
    subtitle: 'Predicted grams divided by true grams for the five photos of each dish; the line at 1x is the truth.',
    desc: 'Strip chart per top-ranked model of predicted mass relative to truth for the overhead photo and four side frames of each dish in the consistency subset.',
    panels: panelsC,
    xLabel: 'Dishes of the consistency subset, ordered by true mass (labels: true grams)',
    domain: [0.25, 4],
    ticks: [0.25, 0.5, 1, 2, 4],
  });

  // 6. ingredients: zoom on the cluster; far outliers are listed in a note instead of stretching the axes
  const prMed = (f: (m: ModelData) => number) => median(ms.map(f));
  const medP = prMed((m) => m.score.ingredients.precision * 100);
  const medR = prMed((m) => m.score.ingredients.recall * 100);
  const inlier = (m: ModelData) => m.score.ingredients.precision * 100 > medP - 25 && m.score.ingredients.recall * 100 > medR - 25;
  const inl = ms.filter(inlier);
  const out = ms.filter((m) => !inlier(m));
  const dom = (v: number[]): [number, number] => [Math.floor(Math.min(...v) / 5 - 0.6) * 5, Math.ceil(Math.max(...v) / 5 + 0.6) * 5];
  svgs['ingredients-precision-recall'] = scatterChart({
    title: 'Ingredient precision and recall',
    subtitle: out.length
      ? `Names matched one-to-one to the truth ingredients. Top right is better. Off the chart: ${out.map((m) => `${shortName(m.modelId)} (precision ${(m.score.ingredients.precision * 100).toFixed(0)}%, recall ${(m.score.ingredients.recall * 100).toFixed(0)}%)`).join('; ')}.`
      : 'Names matched one-to-one to the truth ingredients. Top right is better.',
    desc: 'Scatter of ingredient recall against precision for each model.',
    xLabel: 'Precision (share of predicted items that are real ingredients, %)',
    yLabel: 'Recall (share of visible truth ingredients named, %)',
    points: inl.map((m) => ({ id: m.modelId, label: name(m), x: m.score.ingredients.precision * 100, y: m.score.ingredients.recall * 100, color: col(m), emphasis: emph(m) })),
    xDomain: dom(inl.map((m) => m.score.ingredients.precision * 100)),
    yDomain: dom(inl.map((m) => m.score.ingredients.recall * 100)),
    xFormat: (v) => `${v}%`,
    yFormat: (v) => `${v}%`,
    height: 520,
  });

  // 7. latency
  svgs['latency'] = boxStripChart({
    title: 'Latency per call',
    subtitle: 'Successful calls only. Models in ranking order.',
    desc: 'Box and strip plot of call latency in seconds per model on a log axis.',
    xLabel: 'Latency (seconds, log scale)',
    rows: ms.map((m) => ({ label: name(m), color: col(m), emphasis: emph(m), values: m.calls.filter((c) => c.ok).map((c) => c.latencyMs / 1000) })),
    domain: [0.3, 200],
    xLog: true,
    xTicks: [0.5, 1, 2, 5, 10, 20, 50, 100, 200],
    xFormat: (v) => `${v} s`,
  });

  return { svgs, colors };
}
