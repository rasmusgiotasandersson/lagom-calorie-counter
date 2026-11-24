# model-bench

Benchmarks vision models through OpenRouter on the public [Nutrition5k](https://github.com/google-research-datasets/Nutrition5k) dataset, to choose the app's default model (spec: Models). It calls the models through the app's own `OpenRouterModel` adapter and prompt from `@scc/providers`, so it measures exactly what the app will send.

## What it measures, and why

Terms used below: **MAPE** (mean absolute percentage error) is how far an estimate is from the truth as a percentage, with over- and under-estimates both counted as error, averaged over dishes; **MAE** (mean absolute error) is the same in grams or kcal (kilocalories, the "calories" on food labels). **Bias** is the average error with its sign kept, so it shows a systematic lean. A **percentile** is the value a given share of results stays under: the 90th percentile (p90) is beaten by 9 in 10. A **bootstrap** redraws the sample of dishes at random thousands of times to see how much a number depends on which dishes happened to be picked; **seeded** means the random draws are repeatable. The generated documents ([results.md](bench/results.md), [the report](bench/report/report.md)) each define every term they use, in `src/terms.ts`.

The app calibrates its calorie target against the owner's weight trend, so a model that is consistently 20% low is nearly as useful as an accurate one. Calibration and the app's correction act on totals over many meals, so the correction factor is a ratio of sums, k = sum(true) / sum(predicted) over the overhead photos (the multiplier applied to grams); "bias-corrected" metrics divide predictions by the sum ratio sum(pred) / sum(true). The per-dish median ratio is no longer used. Models are ranked by raw per-dish kcal MAPE (what the user sees on each meal; correction barely changes per-meal scatter), with the weekly kcal error with the gram factor applied shown alongside. An overall score (0-100) also combines per-meal and weekly accuracy, cost, consistency, reliability and speed with fixed weights; the weights, scales and reasons are in `src/composite.ts` and are printed under the table.

Beyond per-dish error the report gives, for mass and kcal:

- **Size slope**: least-squares slope of log(pred) on log(truth). 1 means one factor fits every portion size; below 1, small portions are over-estimated relative to large ones.
- **Weekly error and error over time**: seeded nested bootstrap, |sum(pred x k) / sum(true) - 1|, mean and 90th percentile, for totals of 1 meal to a year. Each draw first resamples the dishes, then draws the meals from that resample, with k fixed as fitted, so the figure includes the uncertainty of k. Raw uses k = 1. For energy, the headline figure uses the model's gram factor, which is what the app applies.
- **Long-run bias**: what stays off in a very long kcal total with the gram factor applied, with its 5th-95th percentile.
- **Factor range**: 5th-95th percentile of the correction factor over seeded bootstrap resamples of the dishes, i.e. how precisely the sample pins it.

Per model:

- **Mass**: sum of predicted item grams against the weighed `total_mass` (overhead photo). MAE, MAPE, signed bias, bias-corrected MAPE.
- **kcal**: each predicted item is matched to a Nutrition5k ingredient by fuzzy name and priced at that ingredient's kcal/g; unmatched items use the median kcal/g over all ingredients, and the share of unmatched grams is reported. Compared with `total_calories`: MAE, MAPE, bias, bias-corrected MAPE. The matching method is documented at the top of `src/match.ts`.
- **Consistency**: on the multi-view subset, the coefficient of variation of the predicted total across the overhead photo and four side-camera frames.
- **Ingredients**: precision and recall of item names against truth ingredients (truth ingredients under 5 g or 3% of the dish are ignored for recall).
- **Reliability and cost**: failure and empty-result rates, latency, provider-reported cost per photo and per 1,000 photos.

The paper's trained RGB-only model (kcal MAE 70.6, 26.1%; mass MAE 40.4 g, 18.8%) appears as a reference row.

## Running it

From `tools/model-bench`:

```bash
pnpm bench:prepare
```

Downloads the metadata and the official `depth_test` split into `.cache/`, draws a seeded sample stratified by kcal tercile and ingredient count (default 80 dishes, seed 1), downloads their overhead photos, and for a consistency subset (default 20 dishes) downloads the four side videos, keeps the middle frame of each with ffmpeg and deletes the videos. The default transiently downloads about 1.6 GB of video; `--views-dishes 3` is a quick check. Options: `--seed`, `--dishes`, `--views-dishes`, `--concurrency`. Writes `bench/manifest.json`.

```bash
pnpm bench:run --estimate-only
```

Prints calls per model and a cost estimate from OpenRouter's public price list (about 1,500 input and 150 output tokens per image), then exits. Needs no key.

```bash
pnpm bench:run --budget 10
```

The paid run. The key comes from `OPENROUTER_API_KEY` in the environment or from `OPENROUTER_API_KEY=...` in a `.env` file at the repo root. Options: `--models a,b` (default `bench/models.json`), `--budget USD` (default 10, must be above 0), `--concurrency 4`, `--locale en`. Each result is stored in `.cache/results/<model>/<dish>__<view>.json`; rerunning skips successful ones and retries failed ones, so a stopped or interrupted run resumes. The run stops cleanly when the next call could exceed the budget (it reserves the estimated cost of calls in flight, and uses the observed average once a model has answered).

```bash
pnpm bench:score
```

Reads the cached results and writes `bench/results.md` (the report) and `bench/results.json`.

```bash
pnpm bench:report
```

Reads the cached results (no network, no key) and writes `bench/report/`: `report.md`, a technical report with method, full error distributions, charts (SVG, generated in `src/charts/`), example dishes with photos and the limitations; `data/*.csv` with every call and every model-by-dish row (columns in `data/README.md`); `photos/` with downscaled Nutrition5k photos (CC BY 4.0) when `.cache/images/` is present. Every number in the report is computed, so it regenerates with the data.

## Files

- `bench/manifest.json`: the sampled dishes with ground truth and image paths. Committed; with the seed it makes the sample reproducible.
- `bench/models.json`: the shortlist of OpenRouter model ids.
- `bench/results.md`, `bench/results.json`: the compact report. Committed.
- `bench/report/`: the full technical report with charts, photos and CSV data. Committed.
- `.cache/`: downloads, images and raw results. Not committed.
- `src/`: pure logic (`csv`, `sample`, `match`, `metrics`, `scoring`, `report`, `pricing`, `runner`, `analysis/` data shaping, `charts/` SVG rendering, `report-md`) apart from I/O and commands (`download`, `prepare`, `run-cmd`, `score-cmd`, `report-cmd`, `main`).

## Dataset attribution

Nutrition5k, Google Research, licensed CC BY 4.0. Thames et al., "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food", CVPR 2021 ([arXiv 2103.03375](https://arxiv.org/abs/2103.03375)).
