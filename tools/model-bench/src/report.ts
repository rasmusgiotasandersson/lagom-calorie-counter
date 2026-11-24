/** Markdown rendering of the scores. Pure. */

import type { Manifest } from './manifest';
import { overallSection } from './composite';
import { PERIODS } from './metrics';
import { termsSection } from './terms';
import type { ModelScore, QuantityScore } from './scoring';

export const PAPER = {
  kcalMae: 70.6,
  kcalMape: 26.1,
  massMae: 40.4,
  massMape: 18.8,
};

const n = (x: number, d = 1): string => (Number.isFinite(x) ? x.toFixed(d) : '—');
const pct = (x: number, d = 1): string => (Number.isFinite(x) ? x.toFixed(d) + '%' : '—');
const signed = (x: number, d = 1): string => (Number.isFinite(x) ? (x > 0 ? '+' : '') + x.toFixed(d) + '%' : '—');
const usd = (x: number, d = 2): string => (Number.isFinite(x) ? '$' + x.toFixed(d) : '—');
const share = (x: number): string => (Number.isFinite(x) ? (x * 100).toFixed(1) + '%' : '—');

const weekly = (w: { mean: number; p90: number }): string => `${pct(w.mean * 100)} / ${pct(w.p90 * 100)}`;
const range = (r: { lo: number; hi: number }): string => (Number.isFinite(r.lo) ? `${r.lo.toFixed(2)}–${r.hi.toFixed(2)}` : '—');

const table = (head: string[], rows: string[][]): string =>
  [`| ${head.join(' | ')} |`, `|${head.map((h) => (h === '#' || h === 'Model' ? '---' : '---:')).join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

/** `ranked` must already be sorted best-first. */
export function renderReport(ranked: readonly ModelScore[], manifest: Manifest): string {
  const out: string[] = [];
  out.push('# Model benchmark results', '');
  out.push(
    `Nutrition5k official test split (depth_test_ids), seeded stratified sample: ${manifest.dishCount} dishes (seed ${manifest.seed}), of which ${manifest.viewsDishCount} also have four side-camera frames for the consistency check. Every model saw the app's real adapter and prompt (\`OpenRouterModel\` from \`@scc/providers\`), locale \`en\`, no hints. Models are ranked by raw per-dish kcal MAPE, because that is the error a user sees on each meal and the bias correction barely changes per-meal scatter; the weekly kcal error with the gram factor applied is shown alongside, since that is what the calorie target depends on.`,
    '',
    'Charts, distributions, example dishes with photos and the raw data: [report/report.md](report/report.md).',
    '',
  );

  out.push(
    termsSection('## Terms', [
      'overall', 'kcal', 'nutrition5k', 'paper', 'stratified', 'seeded', 'error', 'signed', 'mape', 'mae', 'corrected', 'factor', 'factorrange',
      'weekly', 'percentile', 'bootstrap', 'nested', 'longrun', 'cv', 'matching', 'failed',
    ]),
  );
  out.push(overallSection('## Overall score', ranked));
  out.push('## Ranking', '', 'Ranked by per-meal kcal MAPE.', '');
  out.push(
    table(
      ['#', 'Model', 'kcal MAPE', 'Weekly kcal error, gram factor applied (mean / p90)', 'Mass CV (views)', 'Failures', 'Cost / 1,000 photos'],
      ranked.map((s, i) => [
        String(i + 1),
        `\`${s.modelId}\``,
        pct(s.kcal.mape),
        weekly(s.kcal.app.weekly),
        pct(s.consistency.meanCvMass * 100),
        pct(s.reliability.failureRate * 100),
        usd(s.reliability.costPer1000Usd),
      ]),
    ),
    '',
  );

  out.push('## Energy (kcal)', '');
  out.push(
    'Predicted items are mapped to Nutrition5k ingredients by fuzzy name match and priced at that ingredient\'s kcal per gram (unmatched items use the median kcal/g over all ingredients). Bias = mean signed % error, negative = under-estimates. Correction factor = sum of true / sum of predicted over the overhead photos, the multiplier the app would apply (below 1 means the model over-estimates). The factor is a ratio of sums because intake and calibration are totals over many meals. The range is its 5th–95th percentile over bootstrap resamples of the dishes, showing how precisely they pin it.',
    '',
  );
  out.push(
    table(
      ['Model', 'n', 'MAE (kcal)', 'MAPE', 'Bias', 'Correction factor', 'Factor range', 'MAPE bias-corrected', 'Unmatched grams'],
      [
        ...ranked.map((s) => [
          `\`${s.modelId}\``,
          String(s.kcal.n),
          n(s.kcal.mae),
          pct(s.kcal.mape),
          signed(s.kcal.bias),
          n(s.kcal.correctionFactor, 2),
          range(s.kcal.factorRange),
          pct(s.kcal.biasCorrectedMape),
          share(s.kcal.unmatchedGramShare),
        ]),
        ['Paper: trained RGB-only model (reference)', '—', String(PAPER.kcalMae), `${PAPER.kcalMape}%`, '—', '—', '—', '—', '—'],
      ],
    ),
    '',
  );

  out.push('## Mass', '');
  out.push('Sum of predicted item grams against the dish\'s weighed `total_mass`, overhead photo. Correction factor as in the energy table.', '');
  out.push(
    table(
      ['Model', 'n', 'MAE (g)', 'MAPE', 'Bias', 'Correction factor', 'Factor range', 'MAPE bias-corrected'],
      [
        ...ranked.map((s) => [
          `\`${s.modelId}\``,
          String(s.mass.n),
          n(s.mass.mae),
          pct(s.mass.mape),
          signed(s.mass.bias),
          n(s.mass.correctionFactor, 2),
          range(s.mass.factorRange),
          pct(s.mass.biasCorrectedMape),
        ]),
        ['Paper: trained RGB-only model (reference)', '—', String(PAPER.massMae), `${PAPER.massMape}%`, '—', '—', '—', '—'],
      ],
    ),
    '',
  );

  const sizeAndWeek = (title: string, q: (s: ModelScore) => QuantityScore): void => {
    out.push(`### ${title}`, '');
    out.push(
      table(
        ['Model', 'Size slope', 'Weekly error raw (mean / p90)', 'Weekly error corrected (mean / p90)'],
        ranked.map((s) => [`\`${s.modelId}\``, n(q(s).sizeSlope, 2), weekly(q(s).weekly.raw), weekly(q(s).weekly.corrected)]),
      ),
      '',
    );
  };
  out.push('## Size dependence and weekly totals', '');
  out.push(
    'Size slope: least-squares slope of log(predicted) on log(true). 1.00 means the bias is the same at every portion size, so one correction factor suffices; below 1, small portions are over-estimated relative to large ones.',
    '',
    'Weekly error: nested bootstrap of 21 meals (one week), 4,000 draws, seeded: |sum(predicted x factor) / sum(true) - 1|. Each draw first resamples the dishes, then draws the meals from them, with the factor fixed, so the figure includes the uncertainty of the factor. Raw uses factor 1; corrected uses the quantity\'s own factor. For energy that is a diagnostic, since the app applies the gram factor instead; error over time below does as the app does.',
    '',
  );
  sizeAndWeek('Mass', (s) => s.mass);
  sizeAndWeek('Energy (kcal)', (s) => s.kcal);

  out.push('## Error over time', '');
  out.push(
    'Mean error of the running kcal total, by nested bootstrap at three meals a day, with each model\'s gram factor applied as in the app. Long-run bias is the systematic error that remains however long the period, with its 5th to 95th percentile.',
    '',
    table(
      ['Model', ...PERIODS.map((x) => x.label), 'Long-run bias', 'Long-run bias, 90% range'],
      ranked.map((s) => [`\`${s.modelId}\``, ...s.kcal.app.overTime.map((x) => pct(x.app.mean * 100)), signed(s.kcal.app.longRun.estimate * 100), `${signed(s.kcal.app.longRun.lo * 100)} to ${signed(s.kcal.app.longRun.hi * 100)}`]),
    ),
    '',
  );

  out.push('## Consistency across views', '');
  out.push(
    'Coefficient of variation of the predicted total across the overhead photo and the four side-camera frames of the same dish, averaged over the consistency subset (lower is steadier).',
    '',
  );
  out.push(
    table(
      ['Model', 'Dishes', 'Mean CV, grams', 'Mean CV, kcal'],
      ranked.map((s) => [`\`${s.modelId}\``, String(s.consistency.dishes), pct(s.consistency.meanCvMass * 100), pct(s.consistency.meanCvKcal * 100)]),
    ),
    '',
  );

  out.push('## Ingredients', '');
  out.push(
    'Items matched one-to-one to truth ingredients by fuzzy name. Precision: matched items / predicted items. Recall: matched truth ingredients / truth ingredients, ignoring those under 5 g or 3% of the dish mass. Composite names (for example "pasta salad") often fail to match single ingredients, so read these as relative, not absolute.',
    '',
  );
  out.push(
    table(
      ['Model', 'Dishes', 'Precision', 'Recall'],
      ranked.map((s) => [`\`${s.modelId}\``, String(s.ingredients.dishes), share(s.ingredients.precision), share(s.ingredients.recall)]),
    ),
    '',
  );

  out.push('## Reliability and cost', '');
  out.push(
    table(
      ['Model', 'Calls', 'Failed', 'Empty', 'Mean latency', 'Total cost', 'Per photo', 'Per 1,000 photos'],
      ranked.map((s) => [
        `\`${s.modelId}\``,
        String(s.reliability.calls),
        `${s.reliability.failures} (${pct(s.reliability.failureRate * 100)})`,
        `${s.reliability.emptyResults} (${pct(s.reliability.emptyRate * 100)})`,
        Number.isFinite(s.reliability.meanLatencyMs) ? (s.reliability.meanLatencyMs / 1000).toFixed(1) + ' s' : '—',
        usd(s.reliability.totalCostUsd, 3),
        usd(s.reliability.costPerImageUsd, 5),
        usd(s.reliability.costPer1000Usd),
      ]),
    ),
    '',
    'Accuracy figures exclude failed and empty results. Cost is the provider-reported `usage.cost`; failed calls report none and count as zero.',
    '',
  );

  out.push('## Attribution', '');
  out.push(
    `${manifest.dataset}. ${manifest.license}. Thames et al., "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food", CVPR 2021 (arXiv 2103.03375). Reference row: the paper's trained RGB-only model.`,
    '',
  );
  return out.join('\n');
}
