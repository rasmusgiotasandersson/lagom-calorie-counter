/**
 * Sensitivity sweep: each noise setting of the filter at half and at double, over four kinds of simulated person.
 * Reports, per scenario, the error of maintenance (RMSE, kcal/day) and how often the filter's own two-standard-error
 * range covered the truth (it should be about 95%). Run: pnpm --filter @scc/core calibration:sweep
 */
import { DEFAULT_CALIBRATION_PARAMS, type CalibrationParams } from '../../src';
import { score, type Sim } from './simulate';

const SCENARIOS: Record<string, Sim> = {
  'as assumed': { days: 28, truth: 2500, prior: 2200 },
  'messy life': {
    days: 56,
    truth: 2500,
    prior: 2800,
    weighSd: 0.9,
    eatSd: 450,
    logSd: 250,
    driftSd: 5,
    weigh: (i) => i % 7 !== 2 && i % 7 !== 5,
    complete: (i) => i % 10 < 7,
  },
  'diet start': {
    days: 35,
    truth: 2500,
    prior: 2500,
    eat: (i) => (i < 14 ? 2500 : 1900),
    water: (i) => (i < 14 ? 0 : -Math.min(1.5, (i - 14) * 0.25)),
  },
  'logs 10% low': { days: 56, truth: 2500, prior: 2500, logFactor: 0.9 },
};

const N = 100;
const names = Object.keys(SCENARIOS);
const cell = (params: CalibrationParams, name: string) => {
  const r = score(SCENARIOS[name]!, N, params);
  return `${r.rmse.toFixed(0)} / ${(r.coverage * 100).toFixed(0)}% / ${r.surprise.toFixed(2)}`;
};

console.log(`Cells: RMSE kcal/day / coverage of 2 standard errors / mean squared surprise (about 1 when the settings fit). ${N} simulated people each.\n`);
console.log(`| setting | × | ${names.join(' | ')} |`);
console.log(`|---|---|${names.map(() => '---').join('|')}|`);
console.log(`| default | 1 | ${names.map((n) => cell(DEFAULT_CALIBRATION_PARAMS, n)).join(' | ')} |`);
for (const key of Object.keys(DEFAULT_CALIBRATION_PARAMS) as (keyof CalibrationParams)[]) {
  for (const f of [0.5, 2]) {
    const params = { ...DEFAULT_CALIBRATION_PARAMS, [key]: DEFAULT_CALIBRATION_PARAMS[key] * f };
    console.log(`| ${key} | ${f} | ${names.map((n) => cell(params, n)).join(' | ')} |`);
  }
}
