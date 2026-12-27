/**
 * The app's calibration, unchanged, run on a real person's published record (Lucent/health-data: every food eaten,
 * weighed, and fasted weigh-ins), read from GitHub and never stored here. From a start every 30 days it sees only the
 * window before, as if the person had just begun, and is judged on what came after (plan 59).
 * Run: pnpm --filter @scc/core calibration:published
 */
import { addDays, calibrate, KCAL_PER_KG, maintenanceEstimate, type AmountSquares, type CalibrationInput, type DayIntake, type LocalDay } from '../../src';

declare const fetch: (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
declare const console: { log(...a: unknown[]): void };

/** Pinned, so the figures can be reproduced. */
const SOURCE = 'https://raw.githubusercontent.com/Lucent/health-data/3b9a8955650090bee712ccabe0d0786ec134757f';
const KG_PER_LB = 0.45359237;
const DRUG_FROM: LocalDay = '2024-09-17';
const HORIZONS = [7, 30, 60] as const;
const WINDOWS = [30, 90, 180] as const;
/** From the record's own description: male, born 1982, 182 cm; about 4,000 steps a day in 2018–2025. */
const PROFILE = { sex: 'male', birthYear: 1982, heightCm: 182, activity: { work: 'seated', stepsPerDay: 4000, sessions: [] } } as const;

interface EatenMeal { readonly day: LocalDay; readonly kcal: number; readonly carbsG: number }
interface Scenario {
  readonly name: string;
  readonly water: boolean;
  /** Judged from photos: this random error per meal, and everything logged this share of what it was. */
  readonly photo?: { readonly error: number; readonly share: number };
  /** Weigh-ins kept, by days since 1970. */
  readonly keep?: (dayNumber: number) => boolean;
}
const threeAWeek = (n: number) => n % 7 === 0 || n % 7 === 2 || n % 7 === 4;
const SCENARIOS: readonly Scenario[] = [
  { name: 'as recorded', water: true },
  { name: 'as recorded, no water component', water: false },
  { name: 'photo-like errors, 15% low, three weigh-ins a week', water: true, photo: { error: 0.4, share: 0.85 }, keep: threeAWeek },
];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i]!;
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { rows.push([...row, cell]); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  return cell || row.length ? [...rows, [...row, cell]] : rows;
}

async function table(path: string): Promise<Record<string, string>[]> {
  const res = await fetch(`${SOURCE}/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const [head, ...rows] = parseCsv(await res.text());
  return rows.map((r) => Object.fromEntries(head!.map((h, i) => [h, r[i] ?? ''])));
}

/** A seeded normal draw, so every run gives the same figures. */
function normals(seed: number): () => number {
  let s = seed;
  const u = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
}

function logged(meals: readonly EatenMeal[], s: Scenario, seed: number): Map<LocalDay, DayIntake> {
  const z = normals(seed);
  const days = new Map<LocalDay, { kcal: number; carbsG: number; sq: number }>();
  for (const m of meals) {
    const f = s.photo ? s.photo.share * Math.max(0.1, 1 + s.photo.error * z()) : 1;
    const d = days.get(m.day) ?? { kcal: 0, carbsG: 0, sq: 0 };
    days.set(m.day, { kcal: d.kcal + f * m.kcal, carbsG: d.carbsG + f * m.carbsG, sq: d.sq + (f * m.kcal) ** 2 });
  }
  const out = new Map<LocalDay, DayIntake>();
  for (const [day, d] of days) {
    const squares: AmountSquares = s.photo ? { photo: d.sq } : { weighed: d.sq };
    out.set(day, { kcal: d.kcal, complete: true, squares, ...(s.water ? { carbsG: d.carbsG } : {}) });
  }
  return out;
}

const mean = (x: readonly number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const rms = (x: readonly number[]) => Math.sqrt(mean(x.map((v) => v * v)));
const dayNumber = (d: LocalDay) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);

interface Forecast { t: LocalDay; h: number; drug: boolean; error: number; sd: number; stay: number; formula: number }
interface Maintenance { t: LocalDay; drug: boolean; error: number; sd: number; formula: number; /** How much more is eaten in the 60 days after than in the window before, kcal/day. */ more: number }
/**
 * The direct measure's own error, kcal/day, one standard deviation: maintenance goes on drifting over its 60 days (the
 * average is √(60/3) days' drift from the start: 67), and each end is a mean of weigh-ins that share a lingering
 * deviation (0.5 kg, 0.9 of it left each day, as fitted to this record: about 0.4 kg for the mean of two weeks, so 71).
 * Photo-judged meals add their scatter over 60 days: about 45. Added after the first results were seen.
 */
const directSd = (s: Scenario) => Math.hypot(15 * Math.sqrt(20), (0.39 * Math.SQRT2 * KCAL_PER_KG) / 60, s.photo ? 45 : 0);

function run(meals: readonly EatenMeal[], weights: ReadonlyMap<LocalDay, number>, s: Scenario, window: number, last: LocalDay, seed: number) {
  const intake = logged(meals, s, seed);
  const kept = [...weights].filter(([d]) => s.keep?.(dayNumber(d)) ?? true).map(([day, kg]) => ({ day, kg, morning: true }));
  const forecasts: Forecast[] = [];
  const maintenance: Maintenance[] = [];
  const near = (d: LocalDay) => {
    const kg = [...weights].filter(([x]) => Math.abs(dayNumber(x) - dayNumber(d)) <= 7).map(([, w]) => w);
    return kg.length >= 3 ? mean(kg) : undefined;
  };
  const eaten = (from: LocalDay, to: LocalDay) => {
    let sum = 0;
    for (let d = from; d < to; d = addDays(d, 1)) sum += intake.get(d)!.kcal;
    return sum;
  };
  for (let t: LocalDay = '2020-02-01'; addDays(t, 63) <= last; t = addDays(t, 30)) {
    const from = addDays(t, -window);
    const weighIns = kept.filter((w) => w.day >= from && w.day <= t);
    if (weighIns.length < 5 || weighIns.at(-1)!.day < addDays(t, -5)) continue;
    const kg = weighIns[0]!.kg;
    const year = Number(t.slice(0, 4));
    const formula = (w: number) => maintenanceEstimate(PROFILE, w, year);
    const input = (today: LocalDay): CalibrationInput => ({
      from, today, weighIns, priorMaintenance: formula(kg), maintenancePerKg: formula(kg + 0.5) - formula(kg - 0.5),
      // Only what was logged by then, so the usual carbohydrate is not read from the future's.
      intake: new Map([...intake].filter(([d]) => d >= from && d < today)),
    });
    const now = calibrate(input(t));
    const here = now.trend.at(-1)!.kg;
    const drug = addDays(t, 60) >= DRUG_FROM;
    for (const h of HORIZONS) {
      const day = [0, 1, 2, 3].map((i) => addDays(t, h + i)).find((d) => weights.has(d));
      if (!day) continue;
      const expected = calibrate(input(day)).expected!;
      const seen = weights.get(day)!;
      const byFormula = here + (eaten(t, day) - formula(here) * (dayNumber(day) - dayNumber(t))) / KCAL_PER_KG;
      forecasts.push({ t, h, drug, error: seen - expected.kg, sd: expected.sd, stay: seen - here, formula: seen - byFormula });
    }
    const [a, b] = [near(t), near(addDays(t, 60))];
    if (a !== undefined && b !== undefined) {
      const direct = (eaten(t, addDays(t, 60)) - (b - a) * KCAL_PER_KG) / 60;
      maintenance.push({ t, more: eaten(t, addDays(t, 60)) / 60 - eaten(from, t) / window, drug, error: now.maintenance - direct, sd: now.sd, formula: formula(here) - direct });
    }
  }
  return { forecasts, maintenance };
}

async function main() {
  const meals = new Map<string, { day: LocalDay; kcal: number; carbsG: number }>();
  for (const f of await table('intake/intake_foods.csv')) {
    const key = `${f.date} ${f.meal}`;
    const m = meals.get(key) ?? { day: f.date as LocalDay, kcal: 0, carbsG: 0 };
    meals.set(key, { day: m.day, kcal: m.kcal + Number(f.calories), carbsG: m.carbsG + Number(f.carbs_g) });
  }
  const eaten = [...meals.values()];
  const last = eaten.reduce<LocalDay>((a, m) => (m.day > a ? m.day : a), '2011-01-01');
  const weights = new Map((await table('weight/weight.csv')).map((w) => [w.date as LocalDay, Number(w.weight_lbs) * KG_PER_LB]));
  // A day with nothing eaten has no rows in the food list; it is a fast, not a gap (the record's own daily table has no gaps).
  const have = new Set(eaten.map((m) => m.day));
  let fasts = 0;
  for (let d: LocalDay = '2019-06-01'; d <= last; d = addDays(d, 1)) if (!have.has(d)) { eaten.push({ day: d, kcal: 0, carbsG: 0 }); fasts++; }
  console.log(`last day ${last}, days without food since 2019-06: ${fasts}\n`);
  // The random errors are drawn five times, so one lucky or unlucky draw does not decide.
  const results = new Map(SCENARIOS.flatMap((s) => WINDOWS.map((w) => [`${s.name} ${w}`, (s.photo ? [1, 2, 3, 4, 5] : [1]).map((seed) => run(eaten, weights, s, w, last, seed))] as const)));
  const pct = (x: number) => `${Math.round(100 * x)}%`;
  for (const drug of [false, true]) {
    console.log(`## ${drug ? 'On the weight-loss drug' : 'Before the drug'}\n`);
    console.log('| scenario | window, days | ahead, days | forecasts | error, kg | mean error, kg | within 95% range | weight stays, kg | formula, kg |\n|---|---|---|---|---|---|---|---|---|');
    const rows: string[] = [];
    for (const s of SCENARIOS) for (const w of WINDOWS) {
      const runs = results.get(`${s.name} ${w}`)!;
      const r = { forecasts: runs.flatMap((x) => x.forecasts), maintenance: runs.flatMap((x) => x.maintenance) };
      for (const h of HORIZONS) {
        const f = r.forecasts.filter((x) => x.h === h && x.drug === drug);
        if (f.length) console.log(`| ${s.name} | ${w} | ${h} | ${f.length} | ${rms(f.map((x) => x.error)).toFixed(2)} | ${mean(f.map((x) => x.error)).toFixed(2)} | ${pct(mean(f.map((x) => (Math.abs(x.error) <= 1.96 * x.sd ? 1 : 0))))} | ${rms(f.map((x) => x.stay)).toFixed(2)} | ${rms(f.map((x) => x.formula)).toFixed(2)} |`);
      }
      const m = r.maintenance.filter((x) => x.drug === drug);
      if (m.length) rows.push(`| ${s.name} | ${w} | ${m.length} | ${rms(m.map((x) => x.error)).toFixed(0)} | ${mean(m.map((x) => x.error)).toFixed(0)} | ${mean(m.map((x) => x.sd)).toFixed(0)} | ${pct(mean(m.map((x) => (Math.abs(x.error) <= 1.96 * x.sd ? 1 : 0))))} | ${pct(mean(m.map((x) => (Math.abs(x.error) <= 1.96 * Math.hypot(x.sd, directSd(s)) ? 1 : 0))))} | ${rms(m.map((x) => x.formula)).toFixed(0)} | ${mean(m.map((x) => x.formula)).toFixed(0)} |`);
    }
    console.log(`\n| scenario | window, days | starts | maintenance error, kcal | mean error | stated standard error | within 95% range | the same, with the measure's own error | formula error, kcal | formula mean error |\n|---|---|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`);
  }

  console.log('## Does the water component help?\n');
  console.log('Whole stretches, fitted at once: log-likelihood with and without it, and what is learnt.\n');
  console.log('| stretch | weigh-ins | gain in log-likelihood | water learnt, kg | lingering kg | φ | morning scatter, kg |\n|---|---|---|---|---|---|---|');
  for (const [from, to] of [['2020-02-01', '2021-12-31'], ['2022-01-01', '2024-09-16'], ['2024-09-17', last]] as const) {
    const fit = (water: boolean) => {
      const weighIns = [...weights].filter(([d]) => d >= from && d <= to).map(([day, kg]) => ({ day, kg, morning: true }));
      const intake = new Map([...logged(eaten, { name: '', water }, 1)].filter(([d]) => d >= from && d < to));
      const m = (kg: number) => maintenanceEstimate(PROFILE, kg, Number(from.slice(0, 4)));
      const kg = weighIns[0]!.kg;
      return calibrate({ from, today: to, weighIns, intake, priorMaintenance: m(kg), maintenancePerKg: m(kg + 0.5) - m(kg - 0.5) }).fit!;
    };
    const [on, off] = [fit(true), fit(false)];
    console.log(`| ${from} to ${to} | ${on.weighIns} | ${(on.logLikelihood - off.logLikelihood).toFixed(1)} | ${on.water!.kg.toFixed(2)} ± ${on.water!.sd.toFixed(2)} | ${on.lingering.sdKg.toFixed(2)} | ${on.lingering.persistence.toFixed(2)} | ${on.morningSdKg.toFixed(2)} |`);
  }
  console.log('\nForecasts from the same starts, squared error without it less with it (positive: it helps), kg², ± one standard error:\n');
  console.log('| window, days | 7 ahead | 30 ahead | 60 ahead |\n|---|---|---|---|');
  for (const w of WINDOWS) {
    const [on, off] = SCENARIOS.slice(0, 2).map((s) => results.get(`${s.name} ${w}`)![0]!.forecasts);
    const cells = HORIZONS.map((h) => {
      const d = on!.filter((x) => x.h === h).map((x) => off!.find((y) => y.h === h && y.t === x.t)!.error ** 2 - x.error ** 2);
      return `${mean(d).toFixed(2)} ± ${(Math.sqrt(mean(d.map((v) => (v - mean(d)) ** 2)) / (d.length - 1))).toFixed(2)}`;
    });
    console.log(`| ${w} | ${cells.join(' | ')} |`);
  }

  console.log('\n## Does maintenance follow intake?\n');
  console.log('Rise in directly measured maintenance over the estimate, per kcal more eaten a day than in the window before, ± one standard error:\n');
  for (const w of WINDOWS) {
    const m = results.get(`${SCENARIOS[0]!.name} ${w}`)![0]!.maintenance;
    const x = m.map((v) => v.more - mean(m.map((u) => u.more)));
    const y = m.map((v) => -v.error + mean(m.map((u) => u.error)));
    const xx = x.reduce((a, v) => a + v * v, 0);
    const slope = x.reduce((a, v, i) => a + v * y[i]!, 0) / xx;
    const se = Math.sqrt(y.reduce((a, v, i) => a + (v - slope * x[i]!) ** 2, 0) / (m.length - 2) / xx);
    console.log(`- ${w} days: ${slope.toFixed(2)} ± ${se.toFixed(2)}`);
  }
}
main();
