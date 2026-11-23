/** Markdown rendering of the scores. Pure. */

import type { Manifest } from './manifest';
import type { ModelScore } from './scoring';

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

const table = (head: string[], rows: string[][]): string =>
  [`| ${head.join(' | ')} |`, `|${head.map((h) => (h === '#' || h === 'Model' ? '---' : '---:')).join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

/** `ranked` must already be sorted best-first. */
export function renderReport(ranked: readonly ModelScore[], manifest: Manifest): string {
  const out: string[] = [];
  out.push('# Model benchmark results', '');
  out.push(
    `Nutrition5k official test split (depth_test_ids), seeded stratified sample: ${manifest.dishCount} dishes (seed ${manifest.seed}), of which ${manifest.viewsDishCount} also have four side-camera frames for the consistency check. Every model saw the app's real adapter and prompt (\`OpenRouterModel\` from \`@scc/providers\`), locale \`en\`, no hints. Models are ranked by bias-corrected kcal MAPE, because the app calibrates away a constant bias.`,
    '',
  );

  out.push('## Ranking', '');
  out.push(
    table(
      ['#', 'Model', 'kcal MAPE, bias-corrected', 'kcal MAPE', 'Mass CV (views)', 'Failures', 'Cost / 1,000 photos'],
      ranked.map((s, i) => [
        String(i + 1),
        `\`${s.modelId}\``,
        pct(s.kcal.biasCorrectedMape),
        pct(s.kcal.mape),
        pct(s.consistency.meanCvMass * 100),
        pct(s.reliability.failureRate * 100),
        usd(s.reliability.costPer1000Usd),
      ]),
    ),
    '',
  );

  out.push('## Energy (kcal)', '');
  out.push(
    'Predicted items are mapped to Nutrition5k ingredients by fuzzy name match and priced at that ingredient\'s kcal per gram (unmatched items use the median kcal/g over all ingredients). Bias = mean signed % error, negative = under-estimates. Ratio = median predicted / true, the factor calibration would absorb.',
    '',
  );
  out.push(
    table(
      ['Model', 'n', 'MAE (kcal)', 'MAPE', 'Bias', 'Ratio', 'MAPE bias-corrected', 'Unmatched grams'],
      [
        ...ranked.map((s) => [
          `\`${s.modelId}\``,
          String(s.kcal.n),
          n(s.kcal.mae),
          pct(s.kcal.mape),
          signed(s.kcal.bias),
          n(s.kcal.medianRatio, 2),
          pct(s.kcal.biasCorrectedMape),
          share(s.kcal.unmatchedGramShare),
        ]),
        ['Paper: trained RGB-only model (reference)', '—', String(PAPER.kcalMae), `${PAPER.kcalMape}%`, '—', '—', '—', '—'],
      ],
    ),
    '',
  );

  out.push('## Mass', '');
  out.push('Sum of predicted item grams against the dish\'s weighed `total_mass`, overhead photo.', '');
  out.push(
    table(
      ['Model', 'n', 'MAE (g)', 'MAPE', 'Bias', 'Ratio', 'MAPE bias-corrected'],
      [
        ...ranked.map((s) => [
          `\`${s.modelId}\``,
          String(s.mass.n),
          n(s.mass.mae),
          pct(s.mass.mape),
          signed(s.mass.bias),
          n(s.mass.medianRatio, 2),
          pct(s.mass.biasCorrectedMape),
        ]),
        ['Paper: trained RGB-only model (reference)', '—', String(PAPER.massMae), `${PAPER.massMape}%`, '—', '—', '—'],
      ],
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
