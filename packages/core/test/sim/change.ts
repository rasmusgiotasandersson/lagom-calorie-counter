/**
 * Which tells better how weight changed over a period: the fitted line of the weight screen, or the calibration filter,
 * which also reads the food log? Simulated people whose true change is known (plan 51). The truth is tissue weight.
 * Run: pnpm --filter @scc/core exec tsx test/sim/change.ts
 */
import { daysBetween, fitTrend } from '../../src';
import { rng, simulateRun, type Sim } from './simulate';

/** P(T ≤ t) for Student's t with `df` degrees of freedom, by integrating the density from 0. */
function tCdf(t: number, df: number): number {
  const lg = (z: number): number => (z < 1.5 ? lg(z + 1) - Math.log(z) : (z - 0.5) * Math.log(z) - z + 0.5 * Math.log(2 * Math.PI) + 1 / (12 * z) - 1 / (360 * z ** 3));
  const c = Math.exp(lg((df + 1) / 2) - lg(df / 2)) / Math.sqrt(df * Math.PI);
  // Substituting x = √df·tan(a) makes the range finite, so a large t costs nothing.
  const top = Math.atan(Math.abs(t) / Math.sqrt(df));
  const n = 400;
  let area = 0;
  for (let i = 0; i < n; i++) area += Math.cos(((i + 0.5) * top) / n) ** (df - 1);
  area *= (c * Math.sqrt(df) * top) / n;
  return t >= 0 ? 0.5 + area : 0.5 - area;
}
const normalCdf = (z: number) => tCdf(z, 1000);

interface Estimate {
  readonly kg: number;
  /** Probability that weight went down. */
  readonly down: number;
  readonly low: number;
  readonly high: number;
  /** Whether it would name a direction on the screen. */
  readonly says: boolean;
}

/** A person: each draws their own deficit, scatter and lingering deviation, and the formula is off for them by its usual error. */
interface Kind {
  readonly days: number;
  readonly period: number;
  /** What this kind does in the last `period` days, on top of the drawn person. */
  readonly change?: (s: Sim, start: number) => Partial<Sim>;
}

const KINDS: Record<string, Kind> = {
  'new, 16 days': { days: 16, period: 16 },
  'new, 42 days': { days: 42, period: 42 },
  '10 weeks in, last 16 days': { days: 70, period: 16 },
  '…forgets 400 kcal a day in them': { days: 70, period: 16, change: (_, start) => ({ unlogged: (i) => (i >= start ? 400 : 0) }) },
  '…3 feast days at the end, logged': { days: 70, period: 16, change: (s) => ({ eat: (i) => s.eat!(i) + (i >= 67 ? 1200 : 0), carbShare: (i) => (i >= 67 ? 0.55 : 0.45) }) },
  '…3 feast days at the end, not logged': { days: 70, period: 16, change: (s) => ({ eat: (i) => s.eat!(i) + (i >= 67 ? 1200 : 0), unlogged: (i) => (i >= 67 ? 1200 : 0) }) },
};

function person(kind: Kind, seed: number): Sim {
  const gauss = rng(seed * 7919);
  // A normal draw through its own distribution is uniform on 0 to 1.
  const uniform = (lo: number, hi: number) => lo + (hi - lo) * normalCdf(gauss(1));
  const truth = 2500;
  const offset = uniform(-700, 400);
  const start = kind.days - kind.period;
  const base: Sim = {
    days: kind.days,
    changeDays: kind.period,
    truth,
    prior: truth + gauss(0.16 * truth),
    // With history before the period, the person ate at maintenance then.
    eat: (i) => truth + (i >= start ? offset : 0),
    weighSd: uniform(0.2, 0.6),
    lingerKg: uniform(0.1, 0.5),
    lingerPersistence: uniform(0.3, 0.8),
    waterKg: uniform(0.75, 2.25),
  };
  return { ...base, ...kind.change?.(base, start) };
}

/** Solves C·v = b for a symmetric positive definite C, by Cholesky decomposition. */
function solve(C: number[][], b: number[]): number[] {
  const n = b.length;
  const L = C.map((row) => row.map(() => 0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let v = C[i]![j]!;
      for (let k = 0; k < j; k++) v -= L[i]![k]! * L[j]![k]!;
      L[i]![j] = i === j ? Math.sqrt(v) : v / L[j]![j]!;
    }
  const y: number[] = [];
  for (let i = 0; i < n; i++) y.push((b[i]! - y.reduce((a, v, k) => a + L[i]![k]! * v, 0)) / L[i]![i]!);
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let v = y[i]!;
    for (let k = i + 1; k < n; k++) v -= L[k]![i]! * x[k]!;
    x[i] = v / L[i]![i]!;
  }
  return x;
}

/**
 * One slope over the weigh-ins, where two days' deviations from the line share what lingers between them
 * (generalized least squares): the maximum-likelihood slope given the scatter and lingering levels, taken as known.
 */
function slope(days: number[], kg: number[], scatter: number, linger: number, persistence: number): { perDay: number; se: number } {
  const C = days.map((a) => days.map((b) => linger ** 2 * persistence ** Math.abs(a - b) + (a === b ? scatter ** 2 : 0)));
  const dot = (u: number[], v: number[]) => u.reduce((a, x, i) => a + x * v[i]!, 0);
  const one = days.map(() => 1);
  const c1 = solve(C, one);
  const cx = solve(C, days);
  const s11 = dot(one, c1);
  const s1x = dot(one, cx);
  const sxx = dot(days, cx);
  const det = s11 * sxx - s1x ** 2;
  return { perDay: (s11 * dot(cx, kg) - s1x * dot(c1, kg)) / det, se: Math.sqrt(s11 / det) };
}

function methods(kind: Kind, seed: number): { truth: number; line: Estimate; slope: Estimate; model: Estimate } {
  const run = simulateRun(person(kind, seed), seed);
  const to = run.weighIns[run.weighIns.length - 1]!.day;
  const fit = fitTrend(run.weighIns, run.since, to)!;
  const span = fit.change / fit.perDay;
  const half = fit.se * span;
  const q = (() => {
    let lo = 0;
    let hi = 50;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (tCdf(mid, fit.n - 2) < 0.975) lo = mid;
      else hi = mid;
    }
    return lo;
  })();
  // A line with a flat prior: the slope's posterior is Student's t around the fit.
  const line = { kg: fit.change, down: tCdf(-fit.perDay / fit.se, fit.n - 2), low: fit.change - q * half, high: fit.change + q * half, says: fit.clear };
  const inPeriod = run.weighIns.filter((w) => w.day >= run.since);
  const noise = run.result.fit!;
  const g = slope(inPeriod.map((w) => daysBetween(run.since, w.day)), inPeriod.map((w) => w.kg), noise.morningSdKg, noise.lingering.sdKg, noise.lingering.persistence);
  const gDown = normalCdf(-g.perDay / g.se);
  const weighed = { kg: g.perDay * span, down: gDown, low: (g.perDay - 1.96 * g.se) * span, high: (g.perDay + 1.96 * g.se) * span, says: gDown >= 0.975 || gDown <= 0.025 };
  const c = run.result.change!;
  const down = normalCdf(-c.kg / c.sd);
  const model = { kg: c.kg, down, low: c.kg - 1.96 * c.sd, high: c.kg + 1.96 * c.sd, says: down >= 0.975 || down <= 0.025 };
  return { truth: run.change, line, slope: weighed, model };
}

const N = Number(process.env.N ?? 500);
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');

console.log(`${N} simulated people per row.\n`);
console.log('| kind of person | method | typical error, kg | 95% range holds truth | says ≥80% sure | …and is right | says ≥97.5% sure (the line: 2 standard errors) | …and is right |');
console.log('|---|---|---|---|---|---|---|---|');
for (const [name, kind] of Object.entries(KINDS)) {
  const rs = Array.from({ length: N }, (_, i) => methods(kind, i + 1));
  for (const m of ['line', 'slope', 'model'] as const) {
    const right = (r: (typeof rs)[number]) => r[m].down > 0.5 === r.truth < 0;
    const sure = rs.filter((r) => Math.max(r[m].down, 1 - r[m].down) >= 0.8);
    const said = rs.filter((r) => r[m].says);
    const rmse = Math.sqrt(rs.reduce((a, r) => a + (r[m].kg - r.truth) ** 2, 0) / N);
    const held = rs.filter((r) => r.truth >= r[m].low && r.truth <= r[m].high).length;
    console.log(`| ${name} | ${m} | ${rmse.toFixed(2)} | ${pct(held, N)} | ${pct(sure.length, N)} | ${pct(sure.filter(right).length, sure.length)} | ${pct(said.length, N)} | ${pct(said.filter(right).length, said.length)} |`);
  }
}
