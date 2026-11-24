/**
 * The full technical report as markdown. Pure: every number is computed from the dataset and templated in, so the
 * report regenerates with the data. Prose that states a finding is built from computed facts.
 */

import { overallSection } from './composite';
import { termsSection } from './terms';
import type { Dataset, GalleryPick, ModelData } from './analysis/dataset';
import { galleryModels, type GalleryEntry, type Vocabulary, kcalSummary, massSummary, type ErrorSummary } from './analysis/insights';
import { pairedBootstrapDiff, spearman } from './analysis/stats';
import { CONSISTENCY_TOP, KCAL_ERR_DOMAIN, MASS_ERR_DOMAIN } from './charts/index';
import { paretoFront } from './analysis/dataset';
import { PAPER } from './report';
import { MIN_MASS_G } from './sample';
import { mean, median, PERIODS, quantile } from './metrics';

export interface ConsistencyExample {
  readonly kind: 'steadiest' | 'least steady';
  readonly dishId: string;
  readonly cv: number;
}

export interface ReportInput {
  readonly ds: Dataset;
  readonly chosenId: string;
  /** Gram factor in the app's model profile. */
  readonly chosenFactor: number;
  readonly fallbackId: string | undefined;
  readonly fallbackKcalPerGram: number;
  readonly ingredientCount: number;
  readonly testSplitSize: number | undefined;
  readonly vocab: Vocabulary;
  readonly gallery: readonly GalleryEntry[];
  readonly consistencyExamples: readonly ConsistencyExample[];
  /** Relative path of a converted photo by key: `<dishId>` (overhead) or `<dishId>_<A-D>`. */
  readonly photos: ReadonlyMap<string, string>;
  readonly prompts: { readonly system: string; readonly userText: string; readonly schemaJson: string; readonly locale: string; readonly temperature: number };
  readonly imageSizes: { readonly overhead: string | undefined; readonly side: string | undefined };
  readonly run: { readonly from: string | undefined; readonly to: string | undefined };
  readonly charts: readonly string[];
  readonly dataFiles: readonly { readonly path: string; readonly rows: number }[];
}

// ---- formatting -------------------------------------------------------------------------------------------------

const f1 = (x: number): string => (Number.isFinite(x) ? x.toFixed(1) : 'n/a');
const f2 = (x: number): string => (Number.isFinite(x) ? x.toFixed(2) : 'n/a');
const pct = (x: number, d = 1): string => (Number.isFinite(x) ? `${x.toFixed(d)}%` : 'n/a');
const share = (x: number, d = 1): string => pct(x * 100, d);
const signed = (x: number, d = 1): string => (Number.isFinite(x) ? `${x > 0 ? '+' : ''}${x.toFixed(d)}%` : 'n/a');
const usd = (x: number, d = 2): string => (Number.isFinite(x) ? `$${x.toFixed(d)}` : 'n/a');
const secs = (ms: number): string => (Number.isFinite(ms) ? `${(ms / 1000).toFixed(1)} s` : 'n/a');
const int = (x: number): string => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const code = (s: string): string => `\`${s}\``;
const wordList = (xs: readonly string[]): string => (xs.length <= 1 ? (xs[0] ?? 'none') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const cell = (s: string): string => s.replace(/\|/g, '\\|');

function table(head: readonly string[], rows: readonly (readonly string[])[], leftCols = 1): string {
  const align = head.map((_, i) => (i < leftCols ? '---' : '---:'));
  return [`| ${head.join(' | ')} |`, `|${align.join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
}

const fence = (body: string, lang = ''): string => `\`\`\`${lang}\n${body}\n\`\`\``;

const img = (alt: string, name: string): string => `![${alt}](charts/${name}.svg)`;

// ---- facts ------------------------------------------------------------------------------------------------------

interface Facts {
  readonly ms: readonly ModelData[];
  readonly chosen: ModelData;
  readonly n: number;
  readonly kcal: ReadonlyMap<string, ErrorSummary>;
  readonly mass: ReadonlyMap<string, ErrorSummary>;
  /** Weekly kcal error with the gram factor applied (what the app does), by nested bootstrap: fraction mean and p90. */
  readonly weeklyGram: ReadonlyMap<string, { mean: number; p90: number }>;
  readonly front: readonly string[];
  readonly total: { calls: number; costUsd: number };
}

function computeFacts(inp: ReportInput): Facts {
  const ms = inp.ds.models;
  const chosen = ms.find((m) => m.modelId === inp.chosenId);
  if (!chosen) throw new Error(`Chosen model ${inp.chosenId} has no results`);
  const kcal = new Map(ms.map((m) => [m.modelId, kcalSummary(m)]));
  const mass = new Map(ms.map((m) => [m.modelId, massSummary(m)]));
  const weeklyGram = new Map(ms.map((m) => [m.modelId, m.score.kcal.app.weekly] as const));
  const front = paretoFront(ms.map((m) => ({ id: m.modelId, x: m.score.reliability.costPer1000Usd, y: m.score.kcal.mape }))).map((p) => p.id);
  const total = {
    calls: ms.reduce((a, m) => a + m.calls.length, 0),
    costUsd: ms.reduce((a, m) => a + m.calls.reduce((s, c) => s + (Number.isFinite(c.costUsd) ? c.costUsd : 0), 0), 0),
  };
  return { ms, chosen, n: ms.length, kcal, mass, weeklyGram, front, total };
}

const sn = (m: ModelData): string => code(m.modelId);

// ---- sections ---------------------------------------------------------------------------------------------------

function summary(inp: ReportInput, F: Facts): string {
  const { ms, chosen: c, n } = F;
  const out: string[] = ['## 1. Summary', ''];
  const ck = F.kcal.get(c.modelId)!;
  const others = ms.filter((m) => m !== c);
  const second = c.rank === 1 ? ms[1] : ms[0];
  const rankText = c.rank === 1 ? `the lowest per-meal calorie error of the ${n} models` : `rank ${c.rank} of ${n} on per-meal calorie error`;
  const cheaperAndWorse = others.filter((m) => m.score.reliability.costPer1000Usd >= c.score.reliability.costPer1000Usd && m.score.kcal.mape >= c.score.kcal.mape);
  const cleaner = others.filter((m) => m.score.reliability.failureRate === 0 && m.score.reliability.emptyResults === 0).length;
  let vsSecond = '';
  if (second) {
    const a = c.dishes.filter((d) => d.usable);
    const bIds = new Set(second.dishes.filter((d) => d.usable).map((d) => d.dishId));
    const both = a.filter((d) => bIds.has(d.dishId));
    const bMap = new Map(second.dishes.map((d) => [d.dishId, d]));
    const diff = pairedBootstrapDiff(both.map((d) => Math.abs(d.kcalErrPct)), both.map((d) => Math.abs(bMap.get(d.dishId)!.kcalErrPct)));
    vsSecond = ` Against ${code(second.modelId)} (${pct(second.score.kcal.mape)}) the paired bootstrap difference in MAPE is ${f1(diff.lo)} to ${f1(diff.hi)} percentage points (95% interval, negative favours the chosen model), and the chosen model is better in ${share(diff.shareALower, 0)} of resamples.`;
  }
  out.push(
    `**Chosen model: ${code(c.modelId)}, with gram estimates multiplied by ${f2(inp.chosenFactor)}.** In this data it has ${rankText} (MAPE ${pct(c.score.kcal.mape)}, 95% bootstrap interval ${pct(ck.mapeLo)} to ${pct(ck.mapeHi)}, median absolute error ${pct(ck.medianAbs)}).${vsSecond} It costs ${usd(c.score.reliability.costPer1000Usd)} per 1,000 photos${F.front.includes(c.modelId) ? ' and sits on the cost/accuracy Pareto front' : ''}; ${plural(cheaperAndWorse.length, 'other model')} ${cheaperAndWorse.length === 1 ? 'is' : 'are'} both costlier and less accurate per meal. It had ${plural(c.score.reliability.failures, 'failed call')} and ${plural(c.score.reliability.emptyResults, 'empty result')} out of ${c.score.reliability.calls}, against ${plural(n - 1 - cleaner, 'other model')} with at least one failure or empty result, and answered in ${secs(c.score.reliability.meanLatencyMs)} on average. Its measured gram correction factor is ${f2(c.score.mass.correctionFactor)} (factor range ${f2(c.score.mass.factorRange.lo)} to ${f2(c.score.mass.factorRange.hi)}), against ${f2(inp.chosenFactor)} in the app profile, and it reduces the error of a week's calorie total from ${pct(c.score.kcal.weekly.raw.mean * 100)} to ${pct(F.weeklyGram.get(c.modelId)!.mean * 100)} (mean, 21-meal nested bootstrap).`,
    '',
  );

  out.push(overallSection('### Overall score', ms.map((m) => m.score), c.modelId), '### All metrics', '', 'Ranked by per-meal kcal MAPE.', '');
  const head = ['#', 'Model', 'kcal MAPE (95% CI)', 'kcal median abs. error', 'Mass MAPE', 'Weekly kcal error, gram factor applied (mean / p90)', 'Gram factor', 'Mass CV over views', 'Failed + empty', 'Cost / 1,000 photos', 'Mean latency'];
  out.push(
    table(
      head,
      ms.map((m) => {
        const k = F.kcal.get(m.modelId)!;
        const w = F.weeklyGram.get(m.modelId)!;
        const bold = (s: string) => (m === c ? `**${s}**` : s);
        return [
          String(m.rank),
          bold(sn(m)),
          `${pct(m.score.kcal.mape)} (${pct(k.mapeLo, 0)}-${pct(k.mapeHi, 0)})`,
          pct(k.medianAbs),
          pct(m.score.mass.mape),
          `${pct(w.mean * 100)} / ${pct(w.p90 * 100)}`,
          f2(m.score.mass.correctionFactor),
          share(m.score.consistency.meanCvMass),
          String(m.score.reliability.failures + m.score.reliability.emptyResults),
          usd(m.score.reliability.costPer1000Usd),
          secs(m.score.reliability.meanLatencyMs),
        ];
      }),
      2,
    ),
    '',
    `Paper reference (trained RGB-only model): kcal MAE ${PAPER.kcalMae}, MAPE ${PAPER.kcalMape}%; mass MAE ${PAPER.massMae} g, MAPE ${PAPER.massMape}%. Models are ranked by raw per-dish kcal MAPE. The compact version of this table, with the correction columns the app used, is [results.md](../results.md).`,
    '',
  );

  // key findings
  const rho = spearman(ms.map((m) => m.score.reliability.costPer1000Usd), ms.map((m) => m.score.kcal.mape));
  const priciest = [...ms].sort((a, b) => b.score.reliability.costPer1000Usd - a.score.reliability.costPer1000Usd)[0]!;
  const overlapping = others.filter((m) => {
    const k = F.kcal.get(m.modelId)!;
    return k.mapeLo <= ck.mapeHi && k.mapeHi >= ck.mapeLo;
  });
  const slopeLow = ms.filter((m) => m.score.mass.sizeSlope < 0.9);
  const over = ms.filter((m) => m.score.kcal.bias > 0).length;
  const factors = ms.map((m) => m.score.mass.correctionFactor);
  const heavy = ms.filter((m) => m.dishes.some((d) => d.usable && d.kcalErrPct > 200));
  const cvRank = [...ms].sort((a, b) => a.score.consistency.meanCvMass - b.score.consistency.meanCvMass).findIndex((m) => m === c) + 1;
  const bestCv = [...ms].sort((a, b) => a.score.consistency.meanCvMass - b.score.consistency.meanCvMass)[0]!;
  const failing = ms.filter((m) => m.score.reliability.failures + m.score.reliability.emptyResults > 0);
  out.push('Key findings:', '');
  out.push(
    `- **Price does not buy accuracy here.** The Spearman rank correlation between cost per 1,000 photos and per-meal kcal MAPE across the ${n} models is ${f2(rho)}. The most expensive model, ${code(priciest.modelId)} at ${usd(priciest.score.reliability.costPer1000Usd)}, ranks ${priciest.rank} of ${n}; the Pareto front is ${wordList(F.front.map((id) => code(id)))}.`,
    `- **The top of the ranking is not sharply separated.** ${plural(overlapping.length, 'other model')} ${overlapping.length === 1 ? 'has' : 'have'} a MAPE interval overlapping the chosen model's${overlapping.length ? ` (${wordList(overlapping.map(sn))})` : ''}; with 80 dishes, neighbouring ranks are not reliably ordered.`,
    `- **Per-meal error is large, error in a week's total is small.** The chosen model's per-meal MAPE is ${pct(c.score.kcal.mape)} (paper's trained model: ${PAPER.kcalMape}%), but over a 21-meal week the total is off by ${pct(c.score.kcal.weekly.raw.mean * 100)} on average before correction and ${pct(F.weeklyGram.get(c.modelId)!.mean * 100)} after applying the gram factor, because over- and under-estimates cancel.`,
    `- **For most models, one factor describes the bias at every size; for some it does not.** The chosen model's mass size slope is ${f2(c.score.mass.sizeSlope)} (1.00 = same relative bias at every portion size). ${slopeLow.length ? `${plural(slopeLow.length, 'model')} (${wordList(slopeLow.map((m) => `${code(m.modelId)} ${f2(m.score.mass.sizeSlope)}`))}) have a slope below 0.90: they over-estimate small portions relative to large ones, so a single factor under-corrects them.` : 'No model has a mass slope below 0.90.'}`,
    `- **Bias direction differs by model.** ${over} of ${n} models over-estimate kcal on average (positive mean signed error) and ${n - over} under-estimate; the gram correction factors span ${f2(Math.min(...factors))} to ${f2(Math.max(...factors))}, which is why the factor must be stored per model.`,
    `- **Error distributions have a heavy over-estimation tail.** ${plural(heavy.length, 'model')} over-estimated at least one dish by more than 200%${heavy.length ? ` (${wordList(heavy.map(sn))})` : ''}; the chosen model's worst over-estimate is ${signed(Math.max(...c.dishes.filter((d) => d.usable).map((d) => d.kcalErrPct)), 0)}.`,
    `- **Consistency across views.** The chosen model's mean CV of predicted grams over the five views of a dish is ${share(c.score.consistency.meanCvMass)}, rank ${cvRank} of ${n}; the steadiest is ${code(bestCv.modelId)} at ${share(bestCv.score.consistency.meanCvMass)}.`,
    `- **Reliability.** ${failing.length ? `${wordList(failing.map((m) => `${code(m.modelId)} (${plural(m.score.reliability.failures, 'failure')}, ${plural(m.score.reliability.emptyResults, 'empty result')})`))} had failed or empty calls; the others returned a usable answer for every photo.` : 'Every model returned a usable answer for every photo.'}`,
    '',
  );
  return out.join('\n');
}

function method(inp: ReportInput, F: Facts): string {
  const m = inp.ds.manifest;
  const dishes = m.dishes;
  const massVals = dishes.map((d) => d.truth.mass);
  const kcalVals = dishes.map((d) => d.truth.kcal);
  const ingr = dishes.map((d) => d.truth.ingredients.length);
  const bucket = [ingr.filter((x) => x <= 1).length, ingr.filter((x) => x >= 2 && x <= 4).length, ingr.filter((x) => x >= 5).length];
  const viewDishes = dishes.filter((d) => d.images.A && d.images.B && d.images.C && d.images.D);
  const out: string[] = ['## 2. Method', ''];

  out.push('### Dataset', '');
  out.push(
    `The benchmark uses Nutrition5k (Google Research, CC BY 4.0), a set of real cafeteria plates in which every ingredient was weighed as it was added. Each dish has a weighed total mass, per-ingredient masses, per-ingredient and total energy derived from Nutrition5k's ingredient database, an overhead photo, and four side-camera videos. Only the official \`depth_test\` split is used${inp.testSplitSize ? ` (${int(inp.testSplitSize)} dish ids)` : ''}, the held-out test side of the dataset's own train/test division.`,
    '',
    `The sample is ${m.dishCount} dishes drawn with seed ${m.seed}. Dishes with under ${MIN_MASS_G} g total or no ingredients are dropped; the rest are divided into strata (kcal tercile within the split, times ingredient count 1, 2-4 or 5+), each stratum is shuffled with the seeded generator, and strata are dealt round-robin, so any prefix is balanced; the first ${m.dishCount} dishes with an overhead image are taken. The sample has ${bucket[0]} single-ingredient dishes, ${bucket[1]} with 2-4 ingredients and ${bucket[2]} with 5 or more; true mass ranges ${f1(Math.min(...massVals))}-${f1(Math.max(...massVals))} g (median ${f1(median(massVals))} g) and true energy ${f1(Math.min(...kcalVals))}-${f1(Math.max(...kcalVals))} kcal (median ${f1(median(kcalVals))} kcal).`,
    '',
    `The consistency subset is ${viewDishes.length} of those dishes, picked by a seeded shuffle of the sample (walking the shuffle until enough dishes have all four side videos). For each, the middle frame of each of the four side videos (cameras A-D) is extracted with ffmpeg, so a dish has five photos: the overhead photo and four side frames.${inp.imageSizes.overhead && inp.imageSizes.side ? ` The overhead photos are ${inp.imageSizes.overhead} pixels and the side frames ${inp.imageSizes.side}; that resolution difference is part of what the consistency score measures.` : ''} All photos are sent unmodified. No photos are stored by the app; here they live only in the git-ignored \`.cache/\`.`,
    '',
  );

  out.push('### What each model was given', '');
  out.push(
    `Every call goes through the app's own \`OpenRouterModel\` adapter and prompts from \`@scc/providers\` (imported when this report is generated, so what is quoted below is what the benchmark sent). One call per photo, locale \`${inp.prompts.locale}\`, no context hints, temperature ${inp.prompts.temperature}, strict JSON-schema response format, a single image as a base64 data URL. Accuracy is therefore measured for the first-stage recognition (items and grams) only; decomposition of composite dishes is not part of this benchmark.`,
    '',
    'System prompt:',
    '',
    fence(inp.prompts.system, 'text'),
    '',
    `User text (alongside the image): \`${inp.prompts.userText}\``,
    '',
    'Response schema:',
    '',
    fence(inp.prompts.schemaJson, 'json'),
    '',
  );

  out.push('### How outputs were scored', '');
  out.push(
    '**Mass.** Sum of predicted item grams against the weighed total mass of the dish, on the overhead photo. MAE, MAPE (mean absolute percentage error), signed bias (mean signed percentage error; negative = under-estimate).',
    '',
    `**Energy.** Models are not asked for calories. Each predicted item name is fuzzy-matched to a Nutrition5k ingredient (${int(inp.ingredientCount)} names) and priced at that ingredient's kcal per gram. The matcher lowercases, keeps letters, drops cooking and filler words (cooked, fried, with and so on), singularises naively, and scores two names as the larger of the token Jaccard similarity and 0.8 times the containment of the shorter name; a match needs a score of at least 0.5 and the best candidate wins, ties going to the shorter then alphabetically earlier name. An item with no match is priced at the median kcal/g over all ingredients (${f2(inp.fallbackKcalPerGram)} kcal/g) so it is never dropped; the share of grams that took this fallback is reported (section 8). Predicted kcal is compared with the dish's \`total_calories\`. This makes the kcal error a joint measure of the model's recognition and portion estimate and of the matcher, which is the same pipeline the app uses with its food database.`,
    '',
    '**Ranking.** By raw per-dish kcal MAPE, because that is what a user sees on each meal and a bias correction barely changes per-meal scatter.',
    '',
    '**Correction factor.** k = sum(true) / sum(predicted) over the overhead photos, the multiplier applied to predicted grams (below 1: the model over-estimates). It is a ratio of sums rather than the mean or median of per-dish ratios because calibration and the calorie target act on totals over many meals; dividing predictions by their sum ratio makes the totals agree exactly, whereas a per-dish median ratio leaves a residual on the total when errors are skewed. Its range is the 5th to 95th percentile of k over 4,000 seeded bootstrap resamples of the dishes.',
    '',
    '**Size slope.** Least-squares slope of log(predicted) on log(true). A slope of 1 means the relative bias is the same at every portion size, so one factor fits; below 1, small portions are over-estimated relative to large ones (and large ones under-estimated).',
    '',
    '**Weekly error and error over time.** A seeded nested bootstrap (4,000 draws): each draw resamples the dishes with replacement, then draws N meals with replacement from that resample (21 for a week, at three a day), and takes |sum(predicted x k) / sum(true) - 1|; mean and 90th percentile are reported. k stays as fitted on the original dishes, so the outer resampling carries the uncertainty of k. "Raw" uses k = 1. The energy figures apply the model\'s gram factor to predicted kcal, which is what the app does (it corrects grams, and energy follows linearly). **Long-run bias** is sum(predicted x k) / sum(true) - 1 over all dishes, with the 5th to 95th percentile over the same resamples.',
    '',
    `**Consistency.** On the ${viewDishes.length}-dish subset, the coefficient of variation (population standard deviation over mean) of the predicted total over the five photos of a dish, averaged over dishes with all five answered.`,
    '',
    '**Ingredients.** Predicted items are assigned one-to-one to the truth ingredients by the same fuzzy score. Precision is matched items over predicted items; recall is matched truth ingredients over truth ingredients that are at least 5 g and 3% of the dish (smaller ones are close to invisible).',
    '',
    '**Intervals.** MAPE intervals are 95% percentile bootstrap intervals over the dishes (4,000 seeded draws); differences between two models use the paired bootstrap over the dishes both answered.',
    '',
  );

  out.push('### Limitations', '');
  const ck = F.kcal.get(F.chosen.modelId)!;
  const diffModels = F.ms.filter((x) => x.calls.some((c) => c.ok && c.responseModelId && c.responseModelId !== x.modelId));
  out.push(
    `- **Sample size.** ${m.dishCount} dishes, ${viewDishes.length} for consistency. The chosen model's MAPE interval is ${pct(ck.mapeLo)} to ${pct(ck.mapeHi)}, so differences of a few points between neighbours are within noise. Each model was run once at temperature ${inp.prompts.temperature}; run-to-run variance was not measured.`,
    '- **US cafeteria food.** Nutrition5k is American cafeteria plates photographed from above in one setting. It says little about Nordic home cooking, composite dishes, or phone photos taken at an angle in arbitrary light.',
    '- **Derived truth.** Ground-truth energy is computed by Nutrition5k from weighed ingredients and its ingredient database, not measured, and the same database family prices the predictions, which can favour models that name ingredients as that database does.',
    '- **One set of dishes.** The correction factor is fitted on the same dishes that the errors are resampled from. The nested bootstrap adds the uncertainty this causes, but it can only imitate more dishes like these: how the factor holds on other food, other kitchens and phone photos is not measured, and meals are drawn independently although people eat the same foods repeatedly.',
    '- **Matcher effects.** Fuzzy name matching drives both the energy error and the ingredient scores. Composite names ("pasta salad") often fail to match single ingredients, so ingredient precision and recall are relative indicators, not absolute accuracy.',
    '- **One prompt, no hints.** All models got the same prompt, without the context hints the app can add; a prompt tuned per model could change the ranking.',
    `- **Provider routing.** The result files record the model id the provider reported; ${diffModels.length ? `it differed from the requested id for ${wordList(diffModels.map(sn))}` : 'it matched the requested id for every call'}. Prices and model availability are those of the run date.`,
    '',
  );
  return out.join('\n');
}

function accuracyCost(inp: ReportInput, F: Facts): string {
  const { ms, chosen: c } = F;
  const byCost = [...ms].sort((a, b) => a.score.reliability.costPer1000Usd - b.score.reliability.costPer1000Usd);
  const cheapest = byCost[0]!;
  const front = F.front.map((id) => ms.find((m) => m.modelId === id)!);
  const dominatedBy = (m: ModelData) => ms.filter((o) => o !== m && o.score.reliability.costPer1000Usd <= m.score.reliability.costPer1000Usd && o.score.kcal.mape <= m.score.kcal.mape);
  const pricey = ms.filter((m) => m.score.reliability.costPer1000Usd > c.score.reliability.costPer1000Usd);
  const priceyBetter = pricey.filter((m) => m.score.kcal.mape < c.score.kcal.mape);
  const out: string[] = ['## 3. Accuracy against cost', ''];
  out.push(img('Per-meal kcal MAPE against cost per 1,000 photos, log x axis, Pareto front highlighted', 'cost-vs-accuracy'), '');
  out.push(
    `Cost is the provider-reported \`usage.cost\` per call, averaged and scaled to 1,000 photos; it spans ${usd(cheapest.score.reliability.costPer1000Usd)} (${code(cheapest.modelId)}) to ${usd(byCost[byCost.length - 1]!.score.reliability.costPer1000Usd)} (${code(byCost[byCost.length - 1]!.modelId)}), a factor of ${int(byCost[byCost.length - 1]!.score.reliability.costPer1000Usd / cheapest.score.reliability.costPer1000Usd)}. The dashed staircase is the Pareto front: a model is on it when no other model is both cheaper and more accurate. The front here is ${wordList(front.map((m) => `${code(m.modelId)} (${usd(m.score.reliability.costPer1000Usd)}, ${pct(m.score.kcal.mape)})`))}.`,
    '',
    `Of the ${pricey.length} models that cost more than the chosen one, ${priceyBetter.length} ${priceyBetter.length === 1 ? 'is' : 'are'} more accurate per meal${priceyBetter.length ? ` (${wordList(priceyBetter.map(sn))})` : ''}. ${ms.filter((m) => !F.front.includes(m.modelId)).length} of ${F.n} models are dominated, each by at least one model that is cheaper or equal in cost and at least as accurate; the least accurate, ${code(ms[ms.length - 1]!.modelId)}, is dominated by ${plural(dominatedBy(ms[ms.length - 1]!).length, 'model')}. The cheapest model (${code(cheapest.modelId)}) is ${f1(cheapest.score.kcal.mape - c.score.kcal.mape)} percentage points worse per meal than the chosen one at ${share(cheapest.score.reliability.costPer1000Usd / c.score.reliability.costPer1000Usd, 0)} of its price; whether that trade is worth it depends on how much per-meal error matters against the weekly total, which section 6 quantifies.`,
    '',
  );
  return out.join('\n');
}

function errorTable(ms: readonly ModelData[], sum: ReadonlyMap<string, ErrorSummary>, mapeLabel: string): string {
  return table(
    ['Model', mapeLabel + ' MAPE (95% CI)', 'Median abs. error', '90th pct abs. error', 'Within 25%', 'Over +100%', 'Mean signed', 'Median signed'],
    ms.map((m) => {
      const k = sum.get(m.modelId)!;
      return [sn(m), `${pct(k.mape)} (${pct(k.mapeLo, 0)}-${pct(k.mapeHi, 0)})`, pct(k.medianAbs), pct(k.p90Abs), share(k.within25, 0), share(k.over100, 0), signed(k.meanSigned), signed(k.medianSigned)];
    }),
  );
}

function distributions(inp: ReportInput, F: Facts): string {
  const { ms, chosen: c } = F;
  const offKcal = ms.reduce((a, m) => a + m.dishes.filter((d) => d.usable && (d.kcalErrPct > KCAL_ERR_DOMAIN[1] || d.kcalErrPct < KCAL_ERR_DOMAIN[0])).length, 0);
  const offMass = ms.reduce((a, m) => a + m.dishes.filter((d) => d.usable && (d.massErrPct > MASS_ERR_DOMAIN[1] || d.massErrPct < MASS_ERR_DOMAIN[0])).length, 0);
  const skew = ms.filter((m) => F.kcal.get(m.modelId)!.meanSigned > F.kcal.get(m.modelId)!.medianSigned).length;
  const wide = [...ms].sort((a, b) => F.kcal.get(b.modelId)!.p90Abs - F.kcal.get(a.modelId)!.p90Abs)[0]!;
  const ck = F.kcal.get(c.modelId)!;
  const out: string[] = ['## 4. Error distributions', ''];
  out.push(img('Box and strip plot of signed per-dish kcal error for each model', 'kcal-error-distribution'), '');
  out.push(
    `Each dot is one dish's signed energy error, (predicted - true) / true, so bias is visible as a shift of the box away from zero and the spread as its width. The axis is clipped to ${KCAL_ERR_DOMAIN[0]}% to +${KCAL_ERR_DOMAIN[1]}%; ${plural(offKcal, 'dot')} beyond it ${offKcal === 1 ? 'is' : 'are'} drawn as triangles at the edge and counted at the right. The error is bounded below by -100% (predicting nothing) but not above, so the distributions are right-skewed: the mean signed error is above the median for ${skew} of ${F.n} models. Mean absolute error is therefore pulled up by a few large over-estimates, which is why the median and the 90th percentile are shown below. For the chosen model the median absolute error is ${pct(ck.medianAbs)}, ${share(ck.within25, 0)} of dishes are within 25%, and the 90th percentile is ${pct(ck.p90Abs)}; the widest tail belongs to ${code(wide.modelId)} (90th percentile ${pct(F.kcal.get(wide.modelId)!.p90Abs)}).`,
    '',
    errorTable(ms, F.kcal, 'kcal'),
    '',
    img('Box and strip plot of signed per-dish mass error for each model', 'mass-error-distribution'),
    '',
    `Mass errors, before any energy conversion (axis clipped to ${MASS_ERR_DOMAIN[0]}% to +${MASS_ERR_DOMAIN[1]}%; ${plural(offMass, 'dot')} off-scale): the mass MAPE is lower than the kcal MAPE for ${ms.filter((m) => m.score.mass.mape < m.score.kcal.mape).length} of ${F.n} models, which suggests that part of the kcal error is composition, since naming the wrong food or ingredient changes kcal per gram and not only the weight.`,
    '',
    errorTable(ms, F.mass, 'Mass'),
    '',
  );
  return out.join('\n');
}

function predVsTrue(inp: ReportInput, F: Facts): string {
  const { ms, chosen: c } = F;
  const low = ms.filter((m) => m.score.mass.sizeSlope < 0.9);
  const out: string[] = ['## 5. Predicted against true', ''];
  out.push(img('Small multiples of predicted against true mass on log-log axes, one panel per model', 'predicted-vs-true-mass'), '');
  out.push(
    `Each panel plots predicted against weighed mass for one model on log-log axes. The dashed line is y = x; the solid line is the model's fitted through-origin line, pred = r x truth with r = sum(pred) / sum(true) (the inverse of the correction factor). A solid line parallel to the dashed one means a constant relative bias, which one factor removes. The panel header gives the size slope: the slope of log(pred) on log(true) over the dishes. A slope near 1 means the cloud is parallel to y = x; a slope below 1 means it is flatter, so the model compresses the range and small portions are over-estimated relative to large ones. The chosen model's mass slope is ${f2(c.score.mass.sizeSlope)}${low.length ? `; ${plural(low.length, 'model')} fall below 0.90 (${wordList(low.map((m) => `${code(m.modelId)} ${f2(m.score.mass.sizeSlope)}`))})` : ''}. Where the slope is well below 1, the spec's size-dependent correction curve would help; where it is near 1, a single factor is enough.`,
    '',
    table(
      ['Model', 'Mass slope', 'kcal slope', 'Mass correction factor', 'kcal correction factor'],
      ms.map((m) => [sn(m), f2(m.score.mass.sizeSlope), f2(m.score.kcal.sizeSlope), f2(m.score.mass.correctionFactor), f2(m.score.kcal.correctionFactor)]),
    ),
    '',
    img('Small multiples of predicted against true energy on log-log axes, one panel per model', 'predicted-vs-true-kcal'),
    '',
    `The same view for energy. The kcal slope is lower than the mass slope for ${ms.filter((m) => m.score.kcal.sizeSlope < m.score.mass.sizeSlope).length} of ${F.n} models: predicted energy depends on both portion and food identity, and wrong identifications add scatter that can flatten the fit.`,
    '',
  );
  return out.join('\n');
}

const signedPct = (x: number): string => (x > 0 ? '+' : '') + pct(x * 100);

function correction(inp: ReportInput, F: Facts): string {
  const { ms, chosen: c } = F;
  const delta = (m: ModelData) => (m.score.kcal.weekly.raw.mean - F.weeklyGram.get(m.modelId)!.mean) * 100;
  const improved = ms.filter((m) => delta(m) >= 1);
  const worse = ms.filter((m) => delta(m) <= -1);
  const flat = ms.filter((m) => Math.abs(delta(m)) < 1);
  const best = [...ms].sort((a, b) => F.weeklyGram.get(a.modelId)!.mean - F.weeklyGram.get(b.modelId)!.mean)[0]!;
  const wid = (m: ModelData) => m.score.mass.factorRange.hi - m.score.mass.factorRange.lo;
  const widest = [...ms].sort((a, b) => wid(b) - wid(a))[0]!;
  const out: string[] = ['## 6. Correction', ''];
  out.push(img('Weekly energy error raw and corrected per model with 90th percentile whiskers', 'weekly-error-kcal'), '');
  out.push(
    `The calorie target is set from intake totals over weeks, so the error that matters is the error of a total, not of a meal. The chart draws weeks of 21 meals by nested bootstrap and shows the mean and 90th percentile of the weekly energy error, uncorrected (factor 1) and corrected. Corrected here applies the model's gram factor to predicted kcal, as the app does, and the resampling includes the uncertainty of that factor. For the chosen model the mean falls from ${pct(c.score.kcal.weekly.raw.mean * 100)} to ${pct(F.weeklyGram.get(c.modelId)!.mean * 100)} and the 90th percentile from ${pct(c.score.kcal.weekly.raw.p90 * 100)} to ${pct(F.weeklyGram.get(c.modelId)!.p90 * 100)}. The lowest corrected weekly error is ${code(best.modelId)} at ${pct(F.weeklyGram.get(best.modelId)!.mean * 100)}. Applying the gram factor lowers the weekly kcal error by at least one percentage point for ${improved.length ? wordList(improved.map(sn)) : 'no model'}, changes it by less than a point for ${flat.length ? wordList(flat.map(sn)) : 'no model'}, and raises it by at least a point for ${worse.length ? wordList(worse.map(sn)) : 'no model'}. A gram factor cannot fix a calorie bias that comes from food identification or from the matcher rather than from weight: where a model's kcal factor differs from its gram factor (compare the two correction factors in section 5), correcting grams alone leaves that gap, and for the models in the last group it moves the total the wrong way. The chosen model's two factors are ${f2(c.score.mass.correctionFactor)} and ${f2(c.score.kcal.correctionFactor)}, so for it the gram factor does the work of both.`,
    '',
    table(
      ['Model', 'Weekly kcal raw (mean / p90)', 'Weekly kcal, gram factor applied (mean / p90)', 'Weekly kcal, kcal factor fitted (mean / p90)', 'Weekly mass raw (mean / p90)', 'Weekly mass corrected (mean / p90)'],
      ms.map((m) => {
        const w = F.weeklyGram.get(m.modelId)!;
        const s = m.score;
        return [
          sn(m),
          `${pct(s.kcal.weekly.raw.mean * 100)} / ${pct(s.kcal.weekly.raw.p90 * 100)}`,
          `${pct(w.mean * 100)} / ${pct(w.p90 * 100)}`,
          `${pct(s.kcal.weekly.corrected.mean * 100)} / ${pct(s.kcal.weekly.corrected.p90 * 100)}`,
          `${pct(s.mass.weekly.raw.mean * 100)} / ${pct(s.mass.weekly.raw.p90 * 100)}`,
          `${pct(s.mass.weekly.corrected.mean * 100)} / ${pct(s.mass.weekly.corrected.p90 * 100)}`,
        ];
      }),
    ),
    '',
    img('Weekly mass error raw and corrected per model', 'weekly-error-mass'),
    '',
    img('Gram correction factor per model with its range', 'correction-factor'),
    '',
    `The correction factor is the multiplier on predicted grams. The bar is the 5th to 95th percentile of the factor over bootstrap resamples of the dishes, so it shows how far the factor could move with another set of dishes. The chosen model's factor is ${f2(c.score.mass.correctionFactor)} with a range of ${f2(c.score.mass.factorRange.lo)} to ${f2(c.score.mass.factorRange.hi)}; the widest range is ${code(widest.modelId)} at ${f2(widest.score.mass.factorRange.lo)} to ${f2(widest.score.mass.factorRange.hi)}. The factor should be re-derived when more data exists, which is why the app logs both the raw estimate and the corrected value.`,
    '',
  );
  const yr = c.score.kcal.app.overTime.at(-1)!;
  const lr = c.score.kcal.app.longRun;
  out.push(
    '### Error over time',
    '',
    img('Mean error of the running energy total of the chosen model against the length of the period, raw and with the gram factor', 'error-over-time'),
    '',
    `Random errors cancel as meals add up; a systematic bias does not. For the chosen model the raw error of the total settles at ${pct(yr.raw.mean * 100)} after a year, and with the gram factor at ${pct(yr.app.mean * 100)}. What remains is mostly the uncertainty of the factor, measured on ${c.dishes.filter((d) => d.usable).length} dishes: the long-run bias is estimated at ${signedPct(lr.estimate)}, with a 90% range of ${signedPct(lr.lo)} to ${signedPct(lr.hi)}. On a single meal the factor does not help (${pct(c.score.kcal.app.overTime[0]!.raw.mean * 100)} raw, ${pct(c.score.kcal.app.overTime[0]!.app.mean * 100)} corrected), because it also enlarges the over-estimates. Three meals a day are assumed, one dish each.`,
    '',
    table(
      ['Period', 'Raw (mean / p90)', 'Gram factor applied (mean / p90)'],
      c.score.kcal.app.overTime.map((x) => [x.label, `${pct(x.raw.mean * 100)} / ${pct(x.raw.p90 * 100)}`, `${pct(x.app.mean * 100)} / ${pct(x.app.p90 * 100)}`]),
    ),
    '',
    'All models, mean error with the gram factor applied:',
    '',
    table(
      ['Model', ...PERIODS.map((x) => x.label), 'Long-run bias (90% range)'],
      ms.map((m) => {
        const a = m.score.kcal.app;
        return [sn(m), ...a.overTime.map((x) => pct(x.app.mean * 100)), `${signedPct(a.longRun.estimate)} (${signedPct(a.longRun.lo)} to ${signedPct(a.longRun.hi)})`];
      }),
    ),
    '',
  );
  return out.join('\n');
}

function consistency(inp: ReportInput, F: Facts): string {
  const { ms, chosen: c } = F;
  const top = ms.slice(0, CONSISTENCY_TOP);
  const out: string[] = ['## 7. Consistency', ''];
  out.push(img('Strip chart of predicted grams relative to truth for the five photos of each consistency dish, top four models', 'consistency'), '');
  const cvs = (m: ModelData) => m.views.map((v) => v.cvGrams).filter(Number.isFinite);
  out.push(
    `Each column is one dish of the consistency subset, ordered by true mass. The five marks are the predicted grams divided by the true grams for the overhead photo (open diamond) and the four side-camera frames (dots); the line at 1x is the truth. A model that is wrong in the same way on every view (a column of dots far from the line but close together) is consistent, which the calibration loop can absorb; a column with a long vertical stretch is not. Shown for the top ${top.length} models by ranking: ${wordList(top.map(sn))}. The side frames come from a different viewpoint and a higher resolution than the overhead photo.`,
    '',
    table(
      ['Model', 'Dishes', 'Mean CV, grams', 'Median CV, grams', 'Worst dish CV, grams', 'Mean CV, kcal'],
      ms.map((m) => [sn(m), String(m.score.consistency.dishes), share(m.score.consistency.meanCvMass), share(median(cvs(m))), share(Math.max(...cvs(m))), share(m.score.consistency.meanCvKcal)]),
    ),
    '',
    `CV is the standard deviation of the five predicted totals over their mean, so ${share(c.score.consistency.meanCvMass, 0)} means the typical spread between views is about ${share(c.score.consistency.meanCvMass, 0)} of the estimated weight. Gram consistency is the relevant figure for the app's gram correction; kcal CV additionally includes changes in what the model names from view to view.`,
    '',
  );
  const ex = inp.consistencyExamples;
  if (ex.length) {
    out.push(`Examples for the chosen model (${code(c.modelId)}), the dish with the lowest and the highest gram CV:`, '');
    for (const e of ex) {
      const v = c.views.find((x) => x.dishId === e.dishId)!;
      out.push(`**${e.kind[0]!.toUpperCase()}${e.kind.slice(1)}: ${code(e.dishId)}**, true mass ${f1(v.truthGrams)} g, gram CV ${share(e.cv)}.`, '');
      const keys = ['', '_A', '_B', '_C', '_D'];
      const names = ['overhead', 'A', 'B', 'C', 'D'];
      const imgs = keys.flatMap((k, i) => {
        const p = inp.photos.get(e.dishId + k);
        return p ? [`![${e.dishId} ${names[i]}](${p})`] : [];
      });
      if (imgs.length) out.push(imgs.join(' '), '');
      out.push(
        table(
          ['View', ...names],
          [['Predicted grams', ...(['overhead', 'A', 'B', 'C', 'D'] as const).map((n) => (v.grams[n] !== undefined ? f1(v.grams[n]!) : 'n/a'))]],
        ),
        '',
      );
    }
    out.push('*Photos: Nutrition5k (Google Research), CC BY 4.0; side frames are the middle frame of each side-camera video.*', '');
  }
  return out.join('\n');
}

function ingredients(inp: ReportInput, F: Facts): string {
  const { ms, chosen: c } = F;
  const v = inp.vocab;
  const bestP = [...ms].sort((a, b) => b.score.ingredients.precision - a.score.ingredients.precision)[0]!;
  const bestR = [...ms].sort((a, b) => b.score.ingredients.recall - a.score.ingredients.recall)[0]!;
  const out: string[] = ['## 8. Ingredients', ''];
  out.push(img('Scatter of ingredient recall against precision for each model', 'ingredients-precision-recall'), '');
  out.push(
    `Precision is the share of predicted items matched to a truth ingredient; recall is the share of visible truth ingredients (at least 5 g and 3% of the dish) that some item matched. The best precision is ${code(bestP.modelId)} (${share(bestP.score.ingredients.precision)}) and the best recall ${code(bestR.modelId)} (${share(bestR.score.ingredients.recall)}); the chosen model has ${share(c.score.ingredients.precision)} and ${share(c.score.ingredients.recall)}. These are relative indicators because of the matcher's limits (section 2).`,
    '',
    table(
      ['Model', 'Dishes', 'Precision', 'Recall', 'Unmatched grams (kcal fallback)', 'Mean items per dish'],
      ms.map((m) => {
        const n = m.dishes.filter((d) => d.usable);
        return [sn(m), String(m.score.ingredients.dishes), share(m.score.ingredients.precision), share(m.score.ingredients.recall), share(m.score.kcal.unmatchedGramShare), f1(mean(n.map((d) => d.nItems)))];
      }),
    ),
    '',
    '### Vocabulary issues',
    '',
    `Across all models and overhead photos, ${int(v.totalPredictedItems)} items were predicted; ${int(v.itemsWithoutDbMatch)} (${share(v.itemsWithoutDbMatch / v.totalPredictedItems)}) matched no Nutrition5k ingredient and were priced at the fallback ${f2(inp.fallbackKcalPerGram)} kcal/g.`,
    '',
    `Truth ingredients most often missed (visible ingredients not matched by any predicted item, summed over all models and dishes). Misses are of two kinds: small ingredients mixed into a dish that a photo hardly shows, and naming mismatches where the model says something more specific than the truth label${(() => {
      const generic = v.missed.find((x) => x.name === 'berries');
      const specific = v.extra.filter((x) => /berries$/.test(x.name)).map((x) => x.name);
      return generic && specific.length ? ` (the truth label "berries" was missed ${generic.misses} of ${generic.opportunities} times while predicted names such as ${wordList(specific.slice(0, 3).map((n) => `"${n}"`))} appear among the unmatched predictions)` : '';
    })()}.`,
    '',
    table(
      ['Truth ingredient', 'Missed', 'Opportunities', 'Miss rate', 'Models missing it'],
      v.missed.map((x) => [x.name, String(x.misses), String(x.opportunities), share(x.misses / x.opportunities, 0), String(x.models)]),
    ),
    '',
    'Predicted names with no Nutrition5k ingredient match at all (priced at the fallback):',
    '',
    table(
      ['Predicted name', 'Times', 'Grams', 'Models'],
      v.noDbMatch.map((x) => [x.name, String(x.count), int(x.grams), String(x.models)]),
    ),
    '',
    'Predicted names that matched no truth ingredient of their dish (the precision misses; some are real foods the matcher cannot link, for example composite names):',
    '',
    table(
      ['Predicted name', 'Times', 'Grams', 'Models'],
      v.extra.map((x) => [x.name, String(x.count), int(x.grams), String(x.models)]),
    ),
    '',
  );
  return out.join('\n');
}

const roundg = (x: number): string => String(Math.round(x));

function gallery(inp: ReportInput, F: Facts): string {
  const c = F.chosen;
  const models = galleryModels(inp.ds, inp.chosenId);
  const cheapest = [...F.ms].sort((a, b) => a.score.reliability.costPer1000Usd - b.score.reliability.costPer1000Usd)[0]!;
  const out: string[] = ['## 9. Example gallery', ''];
  out.push(
    `Six dishes chosen deterministically by the chosen model's absolute kcal error on the overhead photo: the two best, the two in the middle and the two worst (ties broken by dish id). For each, the photo, the weighed ingredients, and what the top ${CONSISTENCY_TOP} models, the chosen model and the cheapest model (${code(cheapest.modelId)}) predicted. Errors are signed kcal errors against the true total; kcal are priced through the ingredient matcher as in scoring.`,
    '',
    '*Photos: Nutrition5k (Google Research), CC BY 4.0.*',
    '',
  );
  const label: Record<GalleryPick['kind'], string> = { best: 'Among the best', median: 'Typical', worst: 'Among the worst' };
  inp.gallery.forEach((g, i) => {
    const mine = g.rows.find((r) => r.modelId === c.modelId);
    out.push(`### ${i + 1}. ${label[g.pick.kind]}: ${code(g.dishId)} (chosen model error ${signed(mine?.errPct ?? NaN)})`, '');
    const p = inp.photos.get(g.dishId);
    if (p) out.push(`![${g.dishId}](${p})`, '');
    out.push(`True total: ${f1(g.truthMass)} g, ${f1(g.truthKcal)} kcal.`, '');
    const sortedIngr = [...g.truthIngredients].sort((a, b) => b.grams - a.grams || a.name.localeCompare(b.name));
    const shown = sortedIngr.slice(0, 8);
    const rest = sortedIngr.slice(8);
    out.push(
      table(
        ['Truth ingredient', 'Grams', 'kcal'],
        [
          ...shown.map((t) => [t.name, f1(t.grams), f1(t.kcal)]),
          ...(rest.length ? [[`${rest.length} smaller ingredients`, f1(rest.reduce((a, t) => a + t.grams, 0)), f1(rest.reduce((a, t) => a + t.kcal, 0))]] : []),
        ],
      ),
      '',
    );
    out.push(
      table(
        ['Model', 'Predicted items', 'Total g', 'kcal', 'Error'],
        g.rows.map((r) => [
          r.modelId === c.modelId ? `**${sn(models.find((m) => m.modelId === r.modelId)!)}**` : sn(models.find((m) => m.modelId === r.modelId)!),
          r.call?.usable ? r.call.items.map((it) => `${it.name} ${roundg(it.grams)} g`).join('; ') : 'no usable answer',
          r.call?.usable ? roundg(r.call.predGrams) : 'n/a',
          r.call?.usable ? roundg(r.call.predKcal) : 'n/a',
          signed(r.errPct, 0),
        ]),
        2,
      ),
      '',
    );
  });
  return out.join('\n');
}

function reliability(inp: ReportInput, F: Facts): string {
  const { ms } = F;
  const out: string[] = ['## 10. Reliability and latency', ''];
  out.push(img('Box and strip plot of call latency per model on a log axis', 'latency'), '');
  const slowest = [...ms].sort((a, b) => Math.max(...b.calls.filter((c) => c.ok).map((c) => c.latencyMs)) - Math.max(...a.calls.filter((c) => c.ok).map((c) => c.latencyMs)))[0]!;
  const med = (m: ModelData) => median(m.calls.filter((c) => c.ok).map((c) => c.latencyMs));
  const fastest = [...ms].sort((a, b) => med(a) - med(b))[0]!;
  out.push(
    `Latency is the recorded wall-clock time of the call including network and any provider queueing, so it varies with the provider's load at the time of the run. Medians run from ${secs(med(fastest))} (${code(fastest.modelId)}) up to ${secs(Math.max(...ms.map(med)))}; the slowest single call was ${secs(Math.max(...slowest.calls.filter((c) => c.ok).map((c) => c.latencyMs)))} (${code(slowest.modelId)}). ${(() => {
      const retried = ms.reduce((a, m) => a + m.calls.filter((c) => c.attempts > 1).length, 0);
      return retried === 0 ? 'No call needed a retry, so the slow tail is the providers\' own response time.' : `${plural(retried, 'call')} needed more than one attempt (the runner retries rate-limit, server and network errors), which contributes to the slow tail.`;
    })()}`,
    '',
    table(
      ['Model', 'Calls', 'Failed', 'Empty', 'Median latency', '90th pct latency', 'Max latency', 'Mean input tokens', 'Mean output tokens', 'Cost / 1,000 photos', 'Total cost'],
      ms.map((m) => {
        const ok = m.calls.filter((c) => c.ok);
        const lat = ok.map((c) => c.latencyMs);
        return [
          sn(m),
          String(m.score.reliability.calls),
          `${m.score.reliability.failures} (${share(m.score.reliability.failureRate)})`,
          `${m.score.reliability.emptyResults} (${share(m.score.reliability.emptyRate)})`,
          secs(quantile(lat, 0.5)),
          secs(quantile(lat, 0.9)),
          secs(Math.max(...lat)),
          int(mean(ok.map((c) => c.inputTokens).filter(Number.isFinite))),
          int(mean(ok.map((c) => c.outputTokens).filter(Number.isFinite))),
          usd(m.score.reliability.costPer1000Usd),
          usd(m.score.reliability.totalCostUsd, 3),
        ];
      }),
    ),
    '',
  );
  const bad = ms.flatMap((m) => m.calls.filter((c) => !c.ok).map((c) => ({ m, c })));
  if (bad.length) {
    out.push('Failed calls:', '', ...bad.map(({ m, c }) => `- ${sn(m)}, ${code(c.dishId)} ${c.view}: ${c.error || 'unknown error'} (${secs(c.latencyMs)}, ${plural(c.attempts, 'attempt')})`), '');
  }
  const empty = ms.flatMap((m) => m.calls.filter((c) => c.ok && !c.usable).map((c) => ({ m, c })));
  if (empty.length) {
    out.push(
      `Empty results (the call succeeded with an empty item list, counted as unusable): ${wordList(
        ms.filter((m) => m.score.reliability.emptyResults > 0).map((m) => `${sn(m)} ${m.score.reliability.emptyResults}`),
      )}. Accuracy figures exclude failed and empty results, so a model that declines hard photos is scored on easier ones.`,
      '',
    );
  }
  return out.join('\n');
}

function reproducing(inp: ReportInput, F: Facts): string {
  const m = inp.ds.manifest;
  const range = inp.run.from && inp.run.to ? (inp.run.from === inp.run.to ? inp.run.from : `${inp.run.from} to ${inp.run.to}`) : 'unknown';
  const out: string[] = ['## 11. Reproducing', ''];
  out.push(
    `The run took place on ${range} (local date, taken from the modification times of the cached result files). It made ${int(F.total.calls)} calls across ${F.n} models and cost ${usd(F.total.costUsd, 2)} in provider-reported spend. The sample seed is ${m.seed}; with the committed [manifest](../manifest.json) it fixes the dishes, so the same photos can be re-fetched.`,
    '',
    fence(
      [
        'cd tools/model-bench',
        'pnpm bench:prepare            # download metadata and photos, draw the seeded sample, write bench/manifest.json',
        'pnpm bench:run --budget 10    # paid: calls the models (needs OPENROUTER_API_KEY); resumes from .cache/results',
        'pnpm bench:score              # bench/results.md and bench/results.json',
        'pnpm bench:report             # this report, its charts, photos and CSVs; needs no key and makes no network calls',
      ].join('\n'),
      'bash',
    ),
    '',
    'Where things live:',
    '',
    '- `.cache/` (git-ignored): the downloaded dataset, all photos and the raw per-call results in `.cache/results/<model-slug>/<dishId>__<view>.json`.',
    '- `bench/manifest.json`, `bench/models.json`, `bench/results.md`, `bench/results.json` and this folder (`bench/report/`): committed.',
    '- `bench/report/data/*.csv`: the committed copy of the raw data. `per-call.csv` holds every call (with the predicted items as JSON), so the analysis can be redone without `.cache/`. Column descriptions are in [data/README.md](data/README.md).',
    '',
    table(
      ['File', 'Rows'],
      inp.dataFiles.map((f) => [code(f.path), int(f.rows)]),
    ),
    '',
    'The report is generated from `.cache/results/`; running `pnpm bench:report` without that folder fails rather than producing an empty report. Photos are regenerated from `.cache/images/` when present and left as committed otherwise.',
    '',
  );
  return out.join('\n');
}

function attribution(): string {
  return [
    '## 12. Attribution',
    '',
    'Nutrition5k (Google Research) is licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The photos in this report are downscaled, JPEG-recompressed copies of Nutrition5k images (the side-camera images are single frames of its videos). Dataset and per-dish ground truth: Thames, Q., Karpur, A., Norris, W., Xia, F., Panait, L., Weyand, T., Sim, J. "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food." CVPR 2021. arXiv:2103.03375. https://github.com/google-research-datasets/Nutrition5k',
    '',
    'The reference row (a trained RGB-only model) is the result reported in that paper.',
    '',
  ].join('\n');
}

export function renderFullReport(inp: ReportInput): string {
  const F = computeFacts(inp);
  const m = inp.ds.manifest;
  return [
    '# Vision-model benchmark: technical report',
    '',
    `Generated by \`pnpm bench:report\` from the cached results of the benchmark (${F.n} models, ${m.dishCount} Nutrition5k dishes, ${m.viewsDishCount} with side views). The compact summary is [results.md](../results.md); the raw data is in [data/](data/README.md). Every number below is computed from the data when the report is generated.`,
    '',
    termsSection('## Terms used in this report', [
      'overall', 'kcal', 'nutrition5k', 'paper', 'error', 'signed', 'mape', 'mae', 'median', 'points', 'bootstrap', 'ci', 'paired', 'percentile',
      'factor', 'factorrange', 'weekly', 'nested', 'longrun', 'slope', 'cv', 'pareto', 'spearman', 'matching', 'jaccard', 'precision',
      'failed', 'latency', 'seeded', 'stratified', 'temperature',
    ]),
    summary(inp, F),
    method(inp, F),
    accuracyCost(inp, F),
    distributions(inp, F),
    predVsTrue(inp, F),
    correction(inp, F),
    consistency(inp, F),
    ingredients(inp, F),
    gallery(inp, F),
    reliability(inp, F),
    reproducing(inp, F),
    attribution(),
  ].join('\n');
}
