/** Column specs of the committed CSVs. */

import type { Manifest } from '../manifest';
import type { CallRow, DishRow, ModelData } from './dataset';
import type { Column } from './csvout';

export const callColumns: Column<CallRow & { rank: number }>[] = [
  { name: 'model', doc: 'OpenRouter model id.', get: (r) => r.modelId },
  { name: 'rank', doc: 'Rank of the model by raw per-dish kcal MAPE (1 = lowest).', get: (r) => r.rank },
  { name: 'dish_id', doc: 'Nutrition5k dish id.', get: (r) => r.dishId },
  { name: 'view', doc: '`overhead` (the Nutrition5k overhead photo) or `A`-`D` (middle frame of a side-camera video; consistency subset only).', get: (r) => r.view },
  { name: 'ok', doc: 'The call returned a parseable answer.', get: (r) => r.ok },
  { name: 'usable', doc: 'ok and at least one item; accuracy figures use only usable calls.', get: (r) => r.usable },
  { name: 'error', doc: 'Error message of a failed call.', get: (r) => r.error },
  { name: 'items_json', doc: 'Predicted items as a JSON array of `{name, grams}`.', get: (r) => JSON.stringify(r.items) },
  { name: 'n_items', doc: 'Number of predicted items.', get: (r) => r.items.length },
  { name: 'pred_grams', doc: 'Sum of predicted item grams (usable calls).', get: (r) => r.predGrams },
  { name: 'pred_kcal', doc: 'Predicted kcal: each item priced at the kcal/g of its fuzzy-matched Nutrition5k ingredient, unmatched items at the median kcal/g (the same matching as scoring).', get: (r) => r.predKcal },
  { name: 'unmatched_grams', doc: 'Grams of predicted items that matched no ingredient and used the fallback kcal/g.', get: (r) => r.unmatchedGrams },
  { name: 'truth_grams', doc: 'Weighed total mass of the dish (g).', get: (r) => r.truthGrams },
  { name: 'truth_kcal', doc: 'Nutrition5k total calories of the dish (derived from ingredient weights).', get: (r) => r.truthKcal },
  { name: 'input_tokens', doc: 'Prompt tokens reported by the provider.', get: (r) => r.inputTokens },
  { name: 'output_tokens', doc: 'Completion tokens reported by the provider.', get: (r) => r.outputTokens },
  { name: 'cost_usd', doc: 'Provider-reported cost of the call in USD (empty when not reported).', get: (r) => r.costUsd },
  { name: 'latency_ms', doc: 'Wall-clock latency of the (final) call in milliseconds.', get: (r) => r.latencyMs },
  { name: 'attempts', doc: 'Attempts made (retries on 429/5xx or network errors).', get: (r) => r.attempts },
];

export const dishColumns: Column<DishRow & { rank: number }>[] = [
  { name: 'model', doc: 'OpenRouter model id.', get: (r) => r.modelId },
  { name: 'rank', doc: 'Rank of the model by raw per-dish kcal MAPE.', get: (r) => r.rank },
  { name: 'dish_id', doc: 'Nutrition5k dish id.', get: (r) => r.dishId },
  { name: 'usable', doc: 'The overhead call gave at least one item; prediction columns are empty otherwise.', get: (r) => r.usable },
  { name: 'truth_grams', doc: 'Weighed total mass (g).', get: (r) => r.truthGrams },
  { name: 'pred_grams', doc: 'Predicted total grams.', get: (r) => r.predGrams },
  { name: 'mass_err_g', doc: 'pred_grams - truth_grams.', get: (r) => r.massErrG },
  { name: 'mass_err_pct', doc: 'Signed mass error in percent of truth (negative = under-estimate).', get: (r) => r.massErrPct },
  { name: 'mass_ratio', doc: 'pred_grams / truth_grams.', get: (r) => r.massRatio },
  { name: 'truth_kcal', doc: 'Nutrition5k total calories.', get: (r) => r.truthKcal },
  { name: 'pred_kcal', doc: 'Predicted kcal via ingredient matching.', get: (r) => r.predKcal },
  { name: 'kcal_err_kcal', doc: 'pred_kcal - truth_kcal.', get: (r) => r.kcalErrKcal },
  { name: 'kcal_err_pct', doc: 'Signed kcal error in percent of truth.', get: (r) => r.kcalErrPct },
  { name: 'kcal_ratio', doc: 'pred_kcal / truth_kcal.', get: (r) => r.kcalRatio },
  { name: 'n_items', doc: 'Number of predicted items.', get: (r) => r.nItems },
  { name: 'unmatched_grams', doc: 'Predicted grams priced with the fallback kcal/g.', get: (r) => r.unmatchedGrams },
];

export interface DishTruthRow {
  readonly id: string;
  readonly mass: number;
  readonly kcal: number;
  readonly fat: number;
  readonly carb: number;
  readonly protein: number;
  readonly nIngredients: number;
  readonly hasViews: boolean;
  readonly ingredientsJson: string;
}

export const truthRows = (m: Manifest): DishTruthRow[] =>
  m.dishes.map((d) => ({
    id: d.id,
    mass: d.truth.mass,
    kcal: d.truth.kcal,
    fat: d.truth.fat,
    carb: d.truth.carb,
    protein: d.truth.protein,
    nIngredients: d.truth.ingredients.length,
    hasViews: Boolean(d.images.A && d.images.B && d.images.C && d.images.D),
    ingredientsJson: JSON.stringify(d.truth.ingredients),
  }));

export const truthColumns: Column<DishTruthRow>[] = [
  { name: 'dish_id', doc: 'Nutrition5k dish id.', get: (r) => r.id },
  { name: 'truth_grams', doc: 'Weighed total mass (g).', get: (r) => r.mass },
  { name: 'truth_kcal', doc: 'Total calories.', get: (r) => r.kcal },
  { name: 'truth_fat_g', doc: 'Total fat (g).', get: (r) => r.fat },
  { name: 'truth_carb_g', doc: 'Total carbohydrate (g).', get: (r) => r.carb },
  { name: 'truth_protein_g', doc: 'Total protein (g).', get: (r) => r.protein },
  { name: 'n_ingredients', doc: 'Number of weighed ingredients.', get: (r) => r.nIngredients },
  { name: 'in_consistency_subset', doc: 'The dish also has four side-camera frames.', get: (r) => r.hasViews },
  { name: 'ingredients_json', doc: 'Truth ingredients as JSON `{name, grams, kcal}`.', get: (r) => r.ingredientsJson },
];

export const modelColumns: Column<ModelData>[] = [
  { name: 'model', doc: 'OpenRouter model id.', get: (m) => m.modelId },
  { name: 'rank', doc: 'Rank by raw per-dish kcal MAPE.', get: (m) => m.rank },
  { name: 'kcal_mape_pct', doc: 'Mean absolute percentage kcal error per dish (overhead).', get: (m) => m.score.kcal.mape },
  { name: 'kcal_mae', doc: 'Mean absolute kcal error.', get: (m) => m.score.kcal.mae },
  { name: 'kcal_bias_pct', doc: 'Mean signed kcal % error.', get: (m) => m.score.kcal.bias },
  { name: 'kcal_size_slope', doc: 'Slope of log(pred kcal) on log(true kcal).', get: (m) => m.score.kcal.sizeSlope },
  { name: 'kcal_weekly_raw_mean_pct', doc: 'Weekly (21 meals) kcal error by nested bootstrap, uncorrected, mean.', get: (m) => m.score.kcal.weekly.raw.mean * 100 },
  { name: 'kcal_weekly_raw_p90_pct', doc: 'Same, 90th percentile.', get: (m) => m.score.kcal.weekly.raw.p90 * 100 },
  { name: 'kcal_weekly_app_mean_pct', doc: 'Weekly kcal error with the gram factor applied, as in the app, mean.', get: (m) => m.score.kcal.app.weekly.mean * 100 },
  { name: 'kcal_weekly_app_p90_pct', doc: 'Same, 90th percentile.', get: (m) => m.score.kcal.app.weekly.p90 * 100 },
  { name: 'kcal_month_app_mean_pct', doc: 'Same over 90 meals, mean.', get: (m) => m.score.kcal.app.overTime.find((x) => x.meals === 90)!.app.mean * 100 },
  { name: 'kcal_year_app_mean_pct', doc: 'Same over 1,095 meals, mean.', get: (m) => m.score.kcal.app.overTime.find((x) => x.meals === 1095)!.app.mean * 100 },
  { name: 'kcal_long_run_bias_pct', doc: 'Bias of a very long kcal total with the gram factor applied.', get: (m) => m.score.kcal.app.longRun.estimate * 100 },
  { name: 'kcal_long_run_bias_lo_pct', doc: 'Its 5th percentile over bootstrap resamples.', get: (m) => m.score.kcal.app.longRun.lo * 100 },
  { name: 'kcal_long_run_bias_hi_pct', doc: 'Its 95th percentile.', get: (m) => m.score.kcal.app.longRun.hi * 100 },
  { name: 'kcal_weekly_corrected_mean_pct', doc: 'Weekly kcal error after dividing by the kcal sum ratio instead, mean (diagnostic; the app does not do this).', get: (m) => m.score.kcal.weekly.corrected.mean * 100 },
  { name: 'kcal_weekly_corrected_p90_pct', doc: 'Same, 90th percentile.', get: (m) => m.score.kcal.weekly.corrected.p90 * 100 },
  { name: 'mass_mape_pct', doc: 'Mean absolute percentage mass error per dish.', get: (m) => m.score.mass.mape },
  { name: 'mass_mae_g', doc: 'Mean absolute mass error (g).', get: (m) => m.score.mass.mae },
  { name: 'mass_bias_pct', doc: 'Mean signed mass % error.', get: (m) => m.score.mass.bias },
  { name: 'mass_size_slope', doc: 'Slope of log(pred grams) on log(true grams).', get: (m) => m.score.mass.sizeSlope },
  { name: 'mass_correction_factor', doc: 'sum(true) / sum(pred) over overhead photos: the multiplier on grams.', get: (m) => m.score.mass.correctionFactor },
  { name: 'mass_factor_lo', doc: '5th percentile of the factor over bootstrap resamples of the dishes.', get: (m) => m.score.mass.factorRange.lo },
  { name: 'mass_factor_hi', doc: '95th percentile of the factor over bootstrap resamples of the dishes.', get: (m) => m.score.mass.factorRange.hi },
  { name: 'mass_weekly_raw_mean_pct', doc: 'Weekly mass error, uncorrected, mean.', get: (m) => m.score.mass.weekly.raw.mean * 100 },
  { name: 'mass_weekly_corrected_mean_pct', doc: 'Weekly mass error, corrected, mean.', get: (m) => m.score.mass.weekly.corrected.mean * 100 },
  { name: 'cv_grams_pct', doc: 'Mean CV of predicted grams over the five views.', get: (m) => m.score.consistency.meanCvMass * 100 },
  { name: 'cv_kcal_pct', doc: 'Mean CV of predicted kcal over the five views.', get: (m) => m.score.consistency.meanCvKcal * 100 },
  { name: 'ingredient_precision', doc: 'Share of predicted items matched to a truth ingredient.', get: (m) => m.score.ingredients.precision },
  { name: 'ingredient_recall', doc: 'Share of visible truth ingredients matched.', get: (m) => m.score.ingredients.recall },
  { name: 'calls', doc: 'Calls made.', get: (m) => m.score.reliability.calls },
  { name: 'failures', doc: 'Failed calls.', get: (m) => m.score.reliability.failures },
  { name: 'empty_results', doc: 'Successful calls with no items.', get: (m) => m.score.reliability.emptyResults },
  { name: 'mean_latency_ms', doc: 'Mean latency of successful calls.', get: (m) => m.score.reliability.meanLatencyMs },
  { name: 'total_cost_usd', doc: 'Provider-reported spend.', get: (m) => m.score.reliability.totalCostUsd },
  { name: 'cost_per_1000_usd', doc: 'Cost per 1,000 photos.', get: (m) => m.score.reliability.costPer1000Usd },
];
