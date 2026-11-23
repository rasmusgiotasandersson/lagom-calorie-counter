# model-bench

Benchmarks vision models through OpenRouter on the public [Nutrition5k](https://github.com/google-research-datasets/Nutrition5k) dataset, to choose the app's default model (spec: Models). It calls the models through the app's own `OpenRouterModel` adapter and prompt from `@scc/providers`, so it measures exactly what the app will send.

## What it measures, and why

The app calibrates its calorie target against the owner's weight trend, so a model that is consistently 20% low is nearly as useful as an accurate one. The score therefore reports both raw error and the error that remains after dividing out the model's own median predicted/true ratio ("bias-corrected"), and how steady the estimate is across different photos of the same dish. Models are ranked by bias-corrected kcal MAPE.

Per model:

- **Mass**: sum of predicted item grams against the weighed `total_mass` (overhead photo). MAE, MAPE, signed bias.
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

## Files

- `bench/manifest.json`: the sampled dishes with ground truth and image paths. Committed; with the seed it makes the sample reproducible.
- `bench/models.json`: the shortlist of OpenRouter model ids.
- `bench/results.md`, `bench/results.json`: the report. Committed.
- `.cache/`: downloads, images and raw results. Not committed.
- `src/`: pure logic (`csv`, `sample`, `match`, `metrics`, `scoring`, `report`, `pricing`, `runner`) apart from I/O and commands (`download`, `prepare`, `run-cmd`, `score-cmd`, `main`).

## Dataset attribution

Nutrition5k, Google Research, licensed CC BY 4.0. Thames et al., "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food", CVPR 2021 ([arXiv 2103.03375](https://arxiv.org/abs/2103.03375)).
