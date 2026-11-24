# Model benchmark results

Nutrition5k official test split (depth_test_ids), seeded stratified sample: 80 dishes (seed 1), of which 20 also have four side-camera frames for the consistency check. Every model saw the app's real adapter and prompt (`OpenRouterModel` from `@scc/providers`), locale `en`, no hints. Models are ranked by raw per-dish kcal MAPE, because that is the error a user sees on each meal and the bias correction barely changes per-meal scatter; the corrected weekly kcal error is shown alongside, since that is what the calorie target depends on.

Charts, distributions, example dishes with photos and the raw data: [report/report.md](report/report.md).

## Terms

- **Overall score**: One number from 0 to 100 that combines per-meal accuracy, weekly accuracy, cost, consistency, reliability and speed, each weighted by how much it matters to the app. Higher is better. How each part is scored is shown under the table.
- **kcal**: Kilocalories, the unit food labels call "calories".
- **Nutrition5k**: A public dataset from Google Research of about 5,000 real cafeteria dishes, each weighed ingredient by ingredient and photographed from above (the overhead photo) and from four side angles. The weighed values are the "truth" the models are scored against.
- **Paper reference**: The accuracy reported by Nutrition5k's own paper for a model trained specifically on these photos (colour images only, no depth camera). It shows what a purpose-built model achieved, not a general-purpose one like those tested here.
- **Stratified sample**: Dishes drawn so that small, medium and large meals are all represented, instead of purely at random.
- **Seeded**: Random draws start from a fixed number, so running the benchmark again draws exactly the same dishes and gives the same numbers.
- **Per-meal error**: How far a model's estimate for one dish is from the weighed truth, as a percentage of the truth. Over-estimating 500 kcal as 600 kcal is a +20% error.
- **Signed error, bias**: The error with its sign kept: positive means the model over-estimated, negative under-estimated. Averaged over dishes (mean signed error), over- and under-estimates cancel, so what remains is the systematic lean, called the bias.
- **MAPE**: Mean absolute percentage error: the per-meal error with the sign dropped (too high and too low both count), averaged over all dishes. A MAPE of 30% means an estimate is typically off by around 30% one way or the other. Lower is better. "kcal MAPE" is for calories, "mass MAPE" for grams.
- **MAE**: Mean absolute error: the same as MAPE but in the units themselves (kcal or grams) instead of percent.
- **Bias-corrected**: A score recomputed after removing the model's overall bias with its correction factor. It shows the error that is left once the systematic lean is taken out.
- **Gram factor, correction factor**: The number a model's gram estimates are multiplied by to remove its systematic bias: the total true weight divided by the total estimated weight over all dishes. Above 1 the model under-estimates (1.12: the true weights add up to 12% more than its estimates); below 1 it over-estimates. The app stores one per model.
- **Half-sample range**: How precisely the correction factor is measured: it is recomputed on 2,000 random halves of the dishes and the 5th to 95th percentile of those values is given. A narrow range means the factor is well pinned down.
- **Weekly error**: How far a week's total is off, as opposed to a single meal. 21 meals are drawn at random from the dishes (three a day for a week), their estimates and their true values are each added up, and the two totals compared; this is repeated 4,000 times and the mean and p90 are reported. Raw means without correction, corrected means with the correction factor applied. Over- and under-estimates within a week partly cancel, so the weekly error is much smaller than the per-meal error.
- **Percentile, p90**: The value below which a given share of results falls. The 90th percentile (p90) of the weekly error is the error that 9 weeks in 10 stay under; 1 week in 10 is worse. The 5th to 95th percentile range leaves out the most extreme 5% at each end.
- **In-sample**: Measured on the same dishes the correction factor was computed from. Results corrected this way are somewhat optimistic, because the factor fits these dishes better than it will fit new ones.
- **CV over views**: Coefficient of variation: the standard deviation of a model's estimates for the same dish across its five photos (overhead and four side angles), divided by their average. It measures consistency: 15% means the estimates typically differ by about 15% depending only on the camera angle. Lower is steadier.
- **Name matching**: Models are asked for food names and grams, not calories. Each name is matched to a Nutrition5k ingredient by comparing words, and priced at that ingredient's calories per gram. The kcal scores therefore measure the model and the matching together, as in the app.
- **Failed, empty**: A failed call returned an error or an unreadable answer; an empty result was a valid answer listing no food.

## Overall score

Every model on one scale. Each kind of metric is turned into a score from 0 to 100 (100 = best), and the overall score is their weighted average, so it is also out of 100. The column headings give each part's weight. The scores are relative to these 12 models and this sample of dishes, and the weights are a judgment about what matters to the app; they are set in `src/composite.ts`.

| # | Model | **Overall score** | Per-meal accuracy (35%) | Weekly accuracy (25%) | Cost (15%) | Consistency (10%) | Reliability (10%) | Speed (5%) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | `google/gemini-3.1-flash-lite` | **91.2** | 100 | 100 | 53 | 95 | 100 | 75 |
| 2 | `google/gemini-3.5-flash-lite` | **81.4** | 87 | 87 | 46 | 84 | 100 | 76 |
| 3 | `google/gemma-4-26b-a4b-it` | **77.5** | 68 | 73 | 100 | 85 | 69 | 100 |
| 4 | `google/gemini-3.8-flash` | **75.7** | 89 | 87 | 16 | 94 | 100 | 23 |
| 5 | `openai/gpt-6-luna` | **74.3** | 76 | 88 | 61 | 55 | 100 | 22 |
| 6 | `openai/gpt-6.1-terra` | **70.0** | 72 | 85 | 16 | 100 | 100 | 24 |
| 7 | `z-ai/glm-5.3-flash` | **64.8** | 61 | 67 | 59 | 64 | 100 | 29 |
| 8 | `anthropic/claude-haiku-5.5` | **62.9** | 42 | 69 | 65 | 85 | 100 | 55 |
| 9 | `meta/muse-ember` | **61.8** | 54 | 71 | 39 | 91 | 94 | 17 |
| 10 | `qwen/qwen3.8-flash` | **58.9** | 63 | 52 | 47 | 64 | 100 | 7 |
| 11 | `anthropic/claude-sonnet-5.5` | **58.8** | 59 | 67 | 2 | 82 | 100 | 60 |
| 12 | `mistralai/mistral-small-2603` | **46.9** | 23 | 48 | 69 | 36 | 88 | 80 |

How each part is scored:

| Part | Weight | Metric | How it becomes 0-100 | Why it counts |
|---|---:|---|---|---|
| Per-meal accuracy | 35% | kcal MAPE | Relative to the best model: 100 for the lowest MAPE, 50 for twice that. | What the user sees on every meal they log; the main purpose of the model. |
| Weekly accuracy | 25% | Weekly kcal error, corrected (mean) | Relative to the best model, as above. | What the calorie target depends on until calibration against weight takes over. |
| Cost | 15% | Cost per 1,000 photos | On a tenfold scale from the cheapest model: 100 for the cheapest, 50 at 10 times its price, 0 at 100 times. | Paid on every photo, by the user (own key) or by the hosted service. |
| Consistency | 10% | Mass CV over views | Relative to the best model, as above. | The same plate should get the same estimate whatever the camera angle. |
| Reliability | 10% | Share of photos failed or answered empty | 100 with none; each 1% of photos lost costs 10 points. | A lost photo makes the user log the meal by hand. |
| Speed | 5% | Mean latency | Relative to the fastest model, as above. | The user waits for the answer, but a few seconds is tolerable. |

## Ranking

Ranked by per-meal kcal MAPE.

| # | Model | kcal MAPE | Weekly kcal error, corrected (mean / p90) | Mass CV (views) | Failures | Cost / 1,000 photos |
|---|---|---:|---:|---:|---:|---:|
| 1 | `google/gemini-3.1-flash-lite` | 29.6% | 7.1% / 14.5% | 15.5% | 0.0% | $0.55 |
| 2 | `google/gemini-3.8-flash` | 33.3% | 8.2% / 16.4% | 15.7% | 0.0% | $3.01 |
| 3 | `google/gemini-3.5-flash-lite` | 34.0% | 8.1% / 16.9% | 17.6% | 0.0% | $0.74 |
| 4 | `openai/gpt-6-luna` | 38.8% | 8.1% / 16.6% | 26.8% | 0.0% | $0.38 |
| 5 | `openai/gpt-6.1-terra` | 41.3% | 8.3% / 16.9% | 14.8% | 0.0% | $2.96 |
| 6 | `google/gemma-4-26b-a4b-it` | 43.4% | 9.7% / 19.6% | 17.4% | 0.0% | $0.06 |
| 7 | `qwen/qwen3.8-flash` | 46.9% | 13.6% / 27.9% | 23.1% | 0.0% | $0.71 |
| 8 | `z-ai/glm-5.3-flash` | 48.7% | 10.5% / 21.7% | 23.1% | 0.0% | $0.41 |
| 9 | `anthropic/claude-sonnet-5.5` | 50.5% | 10.5% / 21.4% | 18.0% | 0.0% | $5.75 |
| 10 | `meta/muse-ember` | 54.9% | 9.9% / 20.4% | 16.3% | 0.6% | $1.04 |
| 11 | `anthropic/claude-haiku-5.5` | 70.9% | 10.3% / 20.8% | 17.3% | 0.0% | $0.32 |
| 12 | `mistralai/mistral-small-2603` | 127.6% | 14.8% / 31.0% | 40.7% | 0.0% | $0.26 |

## Energy (kcal)

Predicted items are mapped to Nutrition5k ingredients by fuzzy name match and priced at that ingredient's kcal per gram (unmatched items use the median kcal/g over all ingredients). Bias = mean signed % error, negative = under-estimates. Correction factor = sum of true / sum of predicted over the overhead photos, the multiplier the app would apply (below 1 means the model over-estimates). The factor is a ratio of sums because intake and calibration are totals over many meals. The range is its 5th–95th percentile over random half-samples of the dishes, showing how precisely they pin it.

| Model | n | MAE (kcal) | MAPE | Bias | Correction factor | Factor range (half-samples) | MAPE bias-corrected | Unmatched grams |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `google/gemini-3.1-flash-lite` | 80 | 80.1 | 29.6% | -6.3% | 1.13 | 1.05–1.22 | 31.9% | 0.0% |
| `google/gemini-3.8-flash` | 80 | 89.6 | 33.3% | -6.1% | 1.19 | 1.09–1.30 | 36.7% | 0.9% |
| `google/gemini-3.5-flash-lite` | 80 | 92.9 | 34.0% | -13.0% | 1.19 | 1.09–1.29 | 36.7% | 0.0% |
| `openai/gpt-6-luna` | 80 | 90.5 | 38.8% | +1.3% | 1.15 | 1.06–1.25 | 43.4% | 0.0% |
| `openai/gpt-6.1-terra` | 80 | 87.8 | 41.3% | +14.0% | 1.00 | 0.91–1.09 | 41.1% | 0.2% |
| `google/gemma-4-26b-a4b-it` | 79 | 106.5 | 43.4% | +7.5% | 1.14 | 1.03–1.25 | 48.0% | 1.7% |
| `qwen/qwen3.8-flash` | 80 | 127.2 | 46.9% | +16.8% | 1.03 | 0.89–1.19 | 48.7% | 0.3% |
| `z-ai/glm-5.3-flash` | 80 | 108.0 | 48.7% | +19.4% | 1.02 | 0.91–1.14 | 49.7% | 0.2% |
| `anthropic/claude-sonnet-5.5` | 80 | 117.1 | 50.5% | +17.2% | 1.04 | 0.93–1.17 | 52.4% | 0.0% |
| `meta/muse-ember` | 79 | 109.2 | 54.9% | +32.5% | 0.95 | 0.85–1.05 | 51.3% | 0.0% |
| `anthropic/claude-haiku-5.5` | 80 | 121.2 | 70.9% | +48.0% | 0.94 | 0.84–1.04 | 65.0% | 0.0% |
| `mistralai/mistral-small-2603` | 80 | 161.5 | 127.6% | +84.7% | 1.08 | 0.93–1.25 | 139.0% | 0.0% |
| Paper: trained RGB-only model (reference) | — | 70.6 | 26.1% | — | — | — | — | — |

## Mass

Sum of predicted item grams against the dish's weighed `total_mass`, overhead photo. Correction factor as in the energy table.

| Model | n | MAE (g) | MAPE | Bias | Correction factor | Factor range (half-samples) | MAPE bias-corrected |
|---|---:|---:|---:|---:|---:|---:|---:|
| `google/gemini-3.1-flash-lite` | 80 | 39.4 | 23.5% | -8.5% | 1.12 | 1.06–1.19 | 24.1% |
| `google/gemini-3.8-flash` | 80 | 38.0 | 23.2% | -11.6% | 1.16 | 1.10–1.22 | 23.2% |
| `google/gemini-3.5-flash-lite` | 80 | 45.1 | 27.2% | -15.3% | 1.19 | 1.11–1.27 | 27.9% |
| `openai/gpt-6-luna` | 80 | 46.7 | 26.3% | +5.5% | 0.98 | 0.91–1.04 | 25.4% |
| `openai/gpt-6.1-terra` | 80 | 40.8 | 25.9% | +14.8% | 0.91 | 0.86–0.96 | 22.4% |
| `google/gemma-4-26b-a4b-it` | 79 | 45.9 | 25.1% | -4.8% | 1.11 | 1.03–1.19 | 26.9% |
| `qwen/qwen3.8-flash` | 80 | 51.2 | 29.1% | +10.3% | 0.92 | 0.86–0.99 | 25.8% |
| `z-ai/glm-5.3-flash` | 80 | 46.1 | 31.6% | +14.4% | 0.91 | 0.86–0.96 | 28.2% |
| `anthropic/claude-sonnet-5.5` | 80 | 49.1 | 30.8% | +8.8% | 0.99 | 0.92–1.06 | 30.3% |
| `meta/muse-ember` | 79 | 62.8 | 41.3% | +29.1% | 0.82 | 0.77–0.87 | 28.9% |
| `anthropic/claude-haiku-5.5` | 80 | 72.8 | 53.4% | +43.7% | 0.78 | 0.72–0.83 | 34.9% |
| `mistralai/mistral-small-2603` | 80 | 88.3 | 61.8% | +36.5% | 0.91 | 0.80–1.01 | 53.9% |
| Paper: trained RGB-only model (reference) | — | 40.4 | 18.8% | — | — | — | — |

## Size dependence and weekly totals

Size slope: least-squares slope of log(predicted) on log(true). 1.00 means the bias is the same at every portion size, so one correction factor suffices; below 1, small portions are over-estimated relative to large ones.

Weekly error: bootstrap of 21 meals (one week) drawn with replacement from the sampled dishes, 4,000 draws, seeded: |sum(predicted / factor) / sum(true) - 1|. This is what matters for the calorie target, which is set from intake totals over weeks. Raw uses factor 1; corrected divides by the sum ratio. The corrected figure is in-sample (the factor is fitted on the same dishes) and therefore somewhat optimistic.

### Mass

| Model | Size slope | Weekly error raw (mean / p90) | Weekly error corrected (mean / p90) |
|---|---:|---:|---:|
| `google/gemini-3.1-flash-lite` | 1.02 | 10.8% / 18.4% | 5.5% / 11.5% |
| `google/gemini-3.8-flash` | 1.02 | 13.5% / 20.5% | 5.1% / 10.5% |
| `google/gemini-3.5-flash-lite` | 1.07 | 15.6% / 23.8% | 6.2% / 12.9% |
| `openai/gpt-6-luna` | 1.01 | 7.1% / 14.7% | 6.6% / 13.5% |
| `openai/gpt-6.1-terra` | 0.95 | 10.7% / 19.4% | 5.0% / 10.3% |
| `google/gemma-4-26b-a4b-it` | 0.92 | 10.2% / 18.7% | 6.6% / 13.5% |
| `qwen/qwen3.8-flash` | 1.00 | 10.0% / 20.2% | 6.5% / 13.4% |
| `z-ai/glm-5.3-flash` | 0.96 | 10.1% / 19.2% | 5.3% / 11.0% |
| `anthropic/claude-sonnet-5.5` | 0.91 | 6.8% / 14.1% | 6.6% / 13.5% |
| `meta/muse-ember` | 0.92 | 22.2% / 33.5% | 5.8% / 11.8% |
| `anthropic/claude-haiku-5.5` | 0.81 | 29.6% / 43.4% | 6.5% / 13.3% |
| `mistralai/mistral-small-2603` | 0.58 | 15.2% / 32.1% | 11.2% / 22.7% |

### Energy (kcal)

| Model | Size slope | Weekly error raw (mean / p90) | Weekly error corrected (mean / p90) |
|---|---:|---:|---:|
| `google/gemini-3.1-flash-lite` | 0.96 | 11.9% / 21.1% | 7.1% / 14.5% |
| `google/gemini-3.8-flash` | 0.94 | 16.3% / 25.9% | 8.2% / 16.4% |
| `google/gemini-3.5-flash-lite` | 1.01 | 16.0% / 26.4% | 8.1% / 16.9% |
| `openai/gpt-6-luna` | 0.89 | 13.3% / 23.6% | 8.1% / 16.6% |
| `openai/gpt-6.1-terra` | 0.95 | 8.3% / 17.0% | 8.3% / 16.9% |
| `google/gemma-4-26b-a4b-it` | 0.85 | 13.5% / 24.4% | 9.7% / 19.6% |
| `qwen/qwen3.8-flash` | 0.79 | 13.5% / 27.5% | 13.6% / 27.9% |
| `z-ai/glm-5.3-flash` | 0.86 | 10.4% / 21.6% | 10.5% / 21.7% |
| `anthropic/claude-sonnet-5.5` | 0.85 | 10.7% / 21.4% | 10.5% / 21.4% |
| `meta/muse-ember` | 0.83 | 11.4% / 24.5% | 9.9% / 20.4% |
| `anthropic/claude-haiku-5.5` | 0.71 | 12.2% / 25.9% | 10.3% / 20.8% |
| `mistralai/mistral-small-2603` | 0.50 | 15.0% / 29.9% | 14.8% / 31.0% |

## Consistency across views

Coefficient of variation of the predicted total across the overhead photo and the four side-camera frames of the same dish, averaged over the consistency subset (lower is steadier).

| Model | Dishes | Mean CV, grams | Mean CV, kcal |
|---|---:|---:|---:|
| `google/gemini-3.1-flash-lite` | 20 | 15.5% | 26.6% |
| `google/gemini-3.8-flash` | 20 | 15.7% | 30.5% |
| `google/gemini-3.5-flash-lite` | 20 | 17.6% | 21.9% |
| `openai/gpt-6-luna` | 20 | 26.8% | 42.7% |
| `openai/gpt-6.1-terra` | 20 | 14.8% | 33.9% |
| `google/gemma-4-26b-a4b-it` | 16 | 17.4% | 28.3% |
| `qwen/qwen3.8-flash` | 20 | 23.1% | 39.1% |
| `z-ai/glm-5.3-flash` | 20 | 23.1% | 31.3% |
| `anthropic/claude-sonnet-5.5` | 20 | 18.0% | 38.9% |
| `meta/muse-ember` | 19 | 16.3% | 24.4% |
| `anthropic/claude-haiku-5.5` | 20 | 17.3% | 31.7% |
| `mistralai/mistral-small-2603` | 18 | 40.7% | 53.5% |

## Ingredients

Items matched one-to-one to truth ingredients by fuzzy name. Precision: matched items / predicted items. Recall: matched truth ingredients / truth ingredients, ignoring those under 5 g or 3% of the dish mass. Composite names (for example "pasta salad") often fail to match single ingredients, so read these as relative, not absolute.

| Model | Dishes | Precision | Recall |
|---|---:|---:|---:|
| `google/gemini-3.1-flash-lite` | 80 | 75.5% | 69.3% |
| `google/gemini-3.8-flash` | 80 | 76.6% | 68.8% |
| `google/gemini-3.5-flash-lite` | 80 | 72.1% | 66.4% |
| `openai/gpt-6-luna` | 80 | 63.7% | 57.2% |
| `openai/gpt-6.1-terra` | 80 | 78.1% | 72.0% |
| `google/gemma-4-26b-a4b-it` | 79 | 69.9% | 63.5% |
| `qwen/qwen3.8-flash` | 80 | 74.7% | 67.9% |
| `z-ai/glm-5.3-flash` | 80 | 71.8% | 67.4% |
| `anthropic/claude-sonnet-5.5` | 80 | 75.4% | 73.5% |
| `meta/muse-ember` | 79 | 74.5% | 68.8% |
| `anthropic/claude-haiku-5.5` | 80 | 64.7% | 66.6% |
| `mistralai/mistral-small-2603` | 80 | 20.0% | 15.8% |

## Reliability and cost

| Model | Calls | Failed | Empty | Mean latency | Total cost | Per photo | Per 1,000 photos |
|---|---:|---:|---:|---:|---:|---:|---:|
| `google/gemini-3.1-flash-lite` | 160 | 0 (0.0%) | 0 (0.0%) | 1.7 s | $0.088 | $0.00055 | $0.55 |
| `google/gemini-3.8-flash` | 160 | 0 (0.0%) | 0 (0.0%) | 5.3 s | $0.481 | $0.00301 | $3.01 |
| `google/gemini-3.5-flash-lite` | 160 | 0 (0.0%) | 0 (0.0%) | 1.6 s | $0.118 | $0.00074 | $0.74 |
| `openai/gpt-6-luna` | 160 | 0 (0.0%) | 0 (0.0%) | 5.7 s | $0.060 | $0.00038 | $0.38 |
| `openai/gpt-6.1-terra` | 160 | 0 (0.0%) | 0 (0.0%) | 5.3 s | $0.474 | $0.00296 | $2.96 |
| `google/gemma-4-26b-a4b-it` | 160 | 0 (0.0%) | 5 (3.1%) | 1.2 s | $0.010 | $0.00006 | $0.06 |
| `qwen/qwen3.8-flash` | 160 | 0 (0.0%) | 0 (0.0%) | 17.8 s | $0.114 | $0.00071 | $0.71 |
| `z-ai/glm-5.3-flash` | 160 | 0 (0.0%) | 0 (0.0%) | 4.3 s | $0.065 | $0.00041 | $0.41 |
| `anthropic/claude-sonnet-5.5` | 160 | 0 (0.0%) | 0 (0.0%) | 2.1 s | $0.920 | $0.00575 | $5.75 |
| `meta/muse-ember` | 160 | 1 (0.6%) | 0 (0.0%) | 7.3 s | $0.166 | $0.00104 | $1.04 |
| `anthropic/claude-haiku-5.5` | 160 | 0 (0.0%) | 0 (0.0%) | 2.3 s | $0.051 | $0.00032 | $0.32 |
| `mistralai/mistral-small-2603` | 160 | 0 (0.0%) | 2 (1.3%) | 1.6 s | $0.041 | $0.00026 | $0.26 |

Accuracy figures exclude failed and empty results. Cost is the provider-reported `usage.cost`; failed calls report none and count as zero.

## Attribution

Nutrition5k (Google Research), official depth_test split. CC BY 4.0. Thames et al., "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food", CVPR 2021 (arXiv 2103.03375). Reference row: the paper's trained RGB-only model.
