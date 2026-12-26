# #11 Check the calibration on a longer export of Rasmus's data

Scope: project

## What this is

The app estimates a person's maintenance (the calories a day at which weight holds steady) with a Kalman filter: a running estimate that weighs each new observation by how certain it is. Its noise levels are fitted by maximum likelihood (ML): the values under which the person's weigh-ins are most probable. The filter also returns the log-likelihood, a score of how probable the data is under the model, so two models can be compared on the same data.

So far the filter has been checked on simulated people and on a short export of Rasmus's data. This item runs it on a longer export, at least six weeks, expected from mid-January 2027. It does three things: compares the log-likelihood with and without the glycogen-water component (glycogen is carbohydrate stored in muscle and liver, bound to water, which moves the scale without moving fat); reads off the glycogen water the filter learns for him; and reads off the other fitted figures (the lingering deviation, see below).

The item is on the Later list of `PLAN.md` and is not claimed. Its agent is named, and it needs Rasmus's export.

## What we know

- **The water component exists and can be compared.** It was built on 2026-12-14 as the filter's fourth unknown, after the item's line was written ([plans/5-calibration-water-component.md](5-calibration-water-component.md), Outcome; `packages/core/src/calibration.ts`). Rasmus took its three calls the same day: carbohydrate drives it, its size is learnt, gut content is folded in ([DECISIONS.md](../DECISIONS.md), entry of 2026-12-14). The plan's own checks end with "on a longer export of Rasmus's data: the likelihood with and without the component, and the s it learns".
- **What the fit reports.** `calibrate` returns `fit`, holding the log-likelihood (`logLikelihood`), the learnt water (`water.kg` and its standard error), the morning and other-time scatter, the lingering deviation (`lingering`) and the standardized innovations (the distance of each weigh-in from the filter's prediction, in units of the expected spread) (`calibration.ts`, `CalibrationFit`; architecture.md, Calibration).
- **The water's starting point.** It starts from 1.5 kg ± 0.75 kg, from physiology (a store of about 2 kg, three quarters of it taken), and is measured from the person's average carbohydrate, not from none (plan 5, proposal and Outcome). A person whose carbohydrate never varies leaves it at the prior, where it does nothing.
- **What the export gave on 2026-12-14.** The figures are kept out of the repository. The plan called that export too short to compare water or drift ([plans/1-calibration-by-maximum-likelihood.md](1-calibration-by-maximum-likelihood.md), Outcome). The six-week figure comes from [plans/6-calibration-lingering-weigh-in-noise.md](6-calibration-lingering-weigh-in-noise.md): a test for lingering deviations finds one in 15–39% of cases at 16 days and 37–88% at 42, so six weeks is where it starts to be readable. The same page asks for φ and the block averages "as a sanity check rather than a test".
- **What an export contains.** One row per day: `day, kcal, protein_g, fat_g, carbs_g, fibre_g, alcohol_g, complete, weight_kg, weight_morning, trend_kg` (`apps/mobile/src/features/export.ts`, `EXPORT_COLUMNS`). Carbohydrate is there, so the water signal can be rebuilt from it.
- **Where Rasmus's data lives.** Outside the repo; the project's rule is that only aggregate figures go in ([plans/1-calibration-by-maximum-likelihood.md](1-calibration-by-maximum-likelihood.md), "How it is checked"). Whether those aggregates may stay in the plan pages is open as [#24](24-before-publishing-decide-whether-the-aggregate.md) and belongs to Rasmus.
- **The water component is described in [plan 5](5-calibration-water-component.md)**; plan 1's outcome describes the filter before water was added back.

## What we do not know yet

- **How a run without the water component is made** is settled: the sensitivity sweep (`packages/core/test/sim/sweep.ts`) does it by setting `waterKg` and `waterSdKg` to 0, with no change to `calibration.ts`.
- **Whether an export is enough input for the filter.** The filter's per-day input carries each meal's kcal squared by where the amount came from (`DayIntake.squares`, `kcalSquares`), which the CSV does not have. An earlier plan for reading an export ([plans/read-the-calibration-consistency-figure-off-rasmus.md](read-the-calibration-consistency-figure-off-rasmus.md)) described a script, `packages/core/test/sim/real.ts`. I found no such script or package command in the repo (only `calibration:sweep`), and I do not know how the 2026-12-14 run was made. Open: a script that rebuilds the input from the CSV, with a stated stand-in for the missing squares (my guess: the day's kcal times the benchmark's meal error c), or an export that includes them. Rasmus decides whether the export changes; the agent proposes.
- **What counts as the water component earning its place.** No document states a threshold. A log-likelihood gain per extra parameter (a standard way is the Akaike or Bayesian information criterion, which charge for added parameters) is the usual yardstick; which one to use, and what gain is enough, is a call to put to Rasmus. My guess is that a gain of a few log-likelihood units is not worth a decision on its own.
- **Whether his data will show the water at all.** The water is seen only when his carbohydrate varies. No document says how much it varies in his log. If it is steady, the learnt water stays at the prior of 1.5 kg and the likelihood will barely differ; that would be an answer ("his data cannot say"), not a failure. Unknown until the export is read.
- **How much the answer depends on the stand-ins**, such as the incomplete days (whose spread is taken from the complete ones) and the formula prior for maintenance. The sweep says how much simulated people care; for Rasmus it is unknown.
- **When the export exists.** The item says "from mid-January 2027", which assumes logging without large gaps. Only Rasmus can say whether that holds.
- **Whether the drift (15 kcal a day, `driftKcalPerDay`) and the lingering deviation should be compared in the same run.** The item does not ask for it. The same data gives it nearly for free, and plan 1 left drift's value to real data, but adding it is a scope decision for Rasmus.

## What could come first once it is picked up

1. Rasmus says whether the export is ready (six weeks, few gaps) and, if the squares are missing from the CSV, whether to add them to the export or accept a stated stand-in.
2. Run the filter both ways on one input, with the sweep's settings for turning the water off.
3. Check the pipeline on the old short export: it should reproduce the 2026-12-14 figures (kept outside the repository). If it cannot, fix the input before reading anything new.
4. Run the new export both ways and report: the log-likelihood of each, the learnt water with its standard error, the fitted scatters, φ with the block averages, and how much of Rasmus's carbohydrate varies. Aggregate figures only.
5. Put the result to Rasmus with a recommendation on keeping, changing or dropping the water component and its prior. Update plan 5's Outcome and architecture.md's settings table in the same commit as any change, and move the item to `DONE.md`.

This page is a first look, not a plan to carry out. The item is not claimed and stays on the Later list.
