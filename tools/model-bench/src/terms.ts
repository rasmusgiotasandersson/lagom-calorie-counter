/**
 * Plain-language definitions of the terms and statistics the benchmark documents use. Each generated document prints
 * the ones it uses in a terms section before their first use, so a reader can open any document alone. One list, so
 * every document explains a term the same way. The exact formulas are in the report's Method section.
 */

export const TERMS = {
  overall: ['Overall score', 'One number from 0 to 100 that combines per-meal accuracy, weekly accuracy, cost, consistency, reliability and speed, each weighted by how much it matters to the app. Higher is better. How each part is scored is shown under the table.'],
  kcal: ['kcal', 'Kilocalories, the unit food labels call "calories".'],
  nutrition5k: ['Nutrition5k', 'A public dataset from Google Research of about 5,000 real cafeteria dishes, each weighed ingredient by ingredient and photographed from above (the overhead photo) and from four side angles. The weighed values are the "truth" the models are scored against.'],
  paper: ['Paper reference', "The accuracy reported by Nutrition5k's own paper for a model trained specifically on these photos (colour images only, no depth camera). It shows what a purpose-built model achieved, not a general-purpose one like those tested here."],
  error: ['Per-meal error', "How far a model's estimate for one dish is from the weighed truth, as a percentage of the truth. Over-estimating 500 kcal as 600 kcal is a +20% error."],
  signed: ['Signed error, bias', 'The error with its sign kept: positive means the model over-estimated, negative under-estimated. Averaged over dishes (mean signed error), over- and under-estimates cancel, so what remains is the systematic lean, called the bias.'],
  mape: ['MAPE', 'Mean absolute percentage error: the per-meal error with the sign dropped (too high and too low both count), averaged over all dishes. A MAPE of 30% means an estimate is typically off by around 30% one way or the other. Lower is better. "kcal MAPE" is for calories, "mass MAPE" for grams.'],
  mae: ['MAE', 'Mean absolute error: the same as MAPE but in the units themselves (kcal or grams) instead of percent.'],
  median: ['Median absolute error', 'The middle value of the per-meal errors with sign dropped: half the dishes were closer than this, half further off. A few wild misses pull MAPE up but barely move the median.'],
  points: ['Percentage points', 'The difference between two percentages: going from 30% to 33% is 3 percentage points.'],
  bootstrap: ['Bootstrap', 'A way to see how much a number depends on which dishes happened to be in the sample: draw a new sample of the same size from the 80 dishes at random (the same dish may be drawn twice), recompute the number, and repeat thousands of times. The spread of the results shows the uncertainty.'],
  ci: ['95% interval (95% CI)', 'The range that holds the middle 95% of the bootstrap results, so the value for a much larger set of similar dishes very likely lies within it. When two models\' intervals overlap, the data cannot reliably tell them apart. CI stands for confidence interval.'],
  paired: ['Paired bootstrap', 'A bootstrap that compares two models on the same randomly drawn dishes each time, which is fairer than comparing their separate intervals. "Better in 72% of resamples" means the chosen model came out ahead in 72% of those draws.'],
  percentile: ['Percentile, p90', 'The value below which a given share of results falls. The 90th percentile (p90) of the weekly error is the error that 9 weeks in 10 stay under; 1 week in 10 is worse. The 5th to 95th percentile range leaves out the most extreme 5% at each end.'],
  factor: ['Gram factor, correction factor', "The number a model's gram estimates are multiplied by to remove its systematic bias: the total true weight divided by the total estimated weight over all dishes. Above 1 the model under-estimates (1.12: the true weights add up to 12% more than its estimates); below 1 it over-estimates. The app stores one per model."],
  factorrange: ['Factor range', 'How precisely the correction factor is measured: it is recomputed on 4,000 bootstrap samples of the dishes and the 5th to 95th percentile of those values is given. A narrow range means the factor is well pinned down.'],
  weekly: ['Weekly error, error over time', "How far a running total is off, as opposed to a single meal. Meals are drawn at random by nested bootstrap (21 for a week, three a day), their estimates and true values are each added up and the two totals compared; repeated 4,000 times, the mean and p90 are reported. Raw means without correction. With the gram factor is what the app does. Over- and under-estimates partly cancel, so the error of a total is smaller than the per-meal error, but any systematic bias remains."],
  nested: ['Nested bootstrap', 'A bootstrap in two steps, used for the error of a total over many meals. First a new set of dishes is drawn, standing in for other dishes that could have been tested; then the meals are drawn from that set. The correction factor stays as fitted, so the result includes the risk that it does not fit other dishes as well.'],
  longrun: ['Long-run bias', 'The systematic error left in a calorie total over a very long time, once random errors have cancelled, with the gram factor applied. The interval is where it lies in 90% of bootstrap samples.'],
  slope: ['Size slope', 'Whether a model\'s bias changes with portion size, from a straight-line fit of estimated against true weight on a logarithmic scale. 1.00 means the same percentage bias at every size, so a single correction factor fits; below 1, small portions are over-estimated relative to large ones.'],
  cv: ['CV over views', "Coefficient of variation: the standard deviation of a model's estimates for the same dish across its five photos (overhead and four side angles), divided by their average. It measures consistency: 15% means the estimates typically differ by about 15% depending only on the camera angle. Lower is steadier."],
  pareto: ['Pareto front', 'The models that no other model beats on both cost and accuracy at once. Any model off the front has an alternative that is cheaper and more accurate.'],
  spearman: ['Spearman rank correlation', 'Whether two rankings go together, from -1 to 1. Near 1: more expensive models are reliably more accurate; near 0: no relationship; negative: the opposite.'],
  matching: ['Name matching', 'Models are asked for food names and grams, not calories. Each name is matched to a Nutrition5k ingredient by comparing words, and priced at that ingredient\'s calories per gram. The kcal scores therefore measure the model and the matching together, as in the app.'],
  precision: ['Precision, recall', 'For ingredients: precision is the share of the foods a model named that matched an ingredient of the dish; recall is the share of the dish\'s visible ingredients (at least 5 g and 3% of the dish) that the model named. A model that lists few but correct foods has high precision and low recall.'],
  failed: ['Failed, empty', 'A failed call returned an error or an unreadable answer; an empty result was a valid answer listing no food.'],
  latency: ['Latency', 'Time from sending the photo to receiving the answer.'],
  corrected: ['Bias-corrected', "A score recomputed after removing the model's overall bias with its correction factor. It shows the error that is left once the systematic lean is taken out."],
  seeded: ['Seeded', 'Random draws start from a fixed number, so running the benchmark again draws exactly the same dishes and gives the same numbers.'],
  stratified: ['Stratified sample', 'Dishes drawn so that small, medium and large meals are all represented, instead of purely at random.'],
  jaccard: ['Jaccard similarity', 'For two names, the number of words they share divided by the number of distinct words in both together: 1 for the same words, 0 for none in common.'],
  temperature: ['Temperature 0', "The model setting that makes answers as repeatable as possible; each model was run once with it."],
} as const satisfies Record<string, readonly [string, string]>;

export type TermKey = keyof typeof TERMS;

/** A terms section listing the given terms in the given order. */
export function termsSection(heading: string, keys: readonly TermKey[]): string {
  return [heading, '', ...keys.map((k) => `- **${TERMS[k][0]}**: ${TERMS[k][1]}`), ''].join('\n');
}
