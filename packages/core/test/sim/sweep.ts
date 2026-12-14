/**
 * Sensitivity sweep: each number calibration takes as given at half and at double, over kinds of simulated person.
 * Reports, per scenario, the error of maintenance (RMSE, kcal/day) and how often the filter's own two-standard-error
 * range covered the truth (it should be about 95%). The weigh-in scatter is not swept: it is fitted to each person.
 * Run: pnpm --filter @scc/core calibration:sweep
 */
import { DEFAULT_CALIBRATION_SETTINGS, type CalibrationSettings } from '../../src';
import { score, type Sim } from './simulate';

const SCENARIOS: Record<string, Sim> = {
  'as assumed': { days: 28, truth: 2500, prior: 2200 },
  'messy life': {
    days: 56,
    truth: 2500,
    prior: 2800,
    weighSd: 0.9,
    eatSd: 450,
    mealErrorShare: 0.55,
    driftSd: 5,
    weigh: (i) => i % 7 !== 2 && i % 7 !== 5,
    complete: (i) => i % 10 < 7,
  },
  // Glycogen water of 2 kg, not the 1.5 the filter starts from, so it has to learn it.
  'diet start': { days: 35, truth: 2500, prior: 2500, eat: (i) => (i < 14 ? 2500 : 1900), waterKg: 2 },
  'low-carb start': { days: 35, truth: 2500, prior: 2500, eat: (i) => (i < 14 ? 2500 : 1900), carbShare: (i) => (i < 14 ? 0.45 : 0.1), waterKg: 2 },
  'logs 10% low': { days: 56, truth: 2500, prior: 2500, logFactor: 0.9 },
  'weighs everything, 4 weeks': { days: 28, truth: 2500, prior: 2200, amountSource: 'weighed' },
  'drifts, 16 weeks': { days: 112, truth: 2500, prior: 2500, driftSd: 15 },
  // The scale stays high or low for days: a lingering deviation with 0.8 of it left each next day.
  'weigh-ins linger': { days: 112, truth: 2500, prior: 2500, driftSd: 15, weighSd: 0.1, lingerKg: 0.7, lingerPersistence: 0.8 },
};

const N = 100;
const names = Object.keys(SCENARIOS);
const cell = (settings: CalibrationSettings, name: string) => {
  const r = score(SCENARIOS[name]!, N, settings);
  return `${r.rmse.toFixed(0)} / ${(r.coverage * 100).toFixed(0)}%`;
};

console.log(`Cells: RMSE kcal/day / coverage of 2 standard errors. ${N} simulated people each.\n`);
console.log(`| setting | × | ${names.join(' | ')} |`);
console.log(`|---|---|${names.map(() => '---').join('|')}|`);
console.log(`| default | 1 | ${names.map((n) => cell(DEFAULT_CALIBRATION_SETTINGS, n)).join(' | ')} |`);
const off = { ...DEFAULT_CALIBRATION_SETTINGS, waterKg: 0, waterSdKg: 0 };
console.log(`| no water component | – | ${names.map((n) => cell(off, n)).join(' | ')} |`);
for (const key of Object.keys(DEFAULT_CALIBRATION_SETTINGS) as (keyof CalibrationSettings)[]) {
  for (const f of [0.5, 2]) {
    const settings = { ...DEFAULT_CALIBRATION_SETTINGS, [key]: DEFAULT_CALIBRATION_SETTINGS[key] * f };
    console.log(`| ${String(key)} | ${f} | ${names.map((n) => cell(settings, n)).join(' | ')} |`);
  }
}
