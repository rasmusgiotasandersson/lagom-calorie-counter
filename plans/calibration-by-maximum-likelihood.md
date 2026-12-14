# Calibration by maximum likelihood, without unmotivated numbers

## What it is about

Rasmus brought feedback (from a ChatGPT conversation, 2026-12-14) on how calibration should infer maintenance. Its proposal, in short:

- Weight follows energy balance: W_t = W_0 + (1/ρ) Σ_{s≤t} (I_s − TDEE) + ε_t, where I is true intake, TDEE (total daily energy expenditure) is maintenance, ρ is energy per kg of weight change (an approximation) and ε is weigh-in noise, ε ~ N(0, σ_W²), independent from day to day.
- The logged intake X is the true intake plus an error proportional to it: X_t = I_t + η_t, η_t ~ N(0, (c·X_t)²), with the relative error c taken from the model benchmark.
- TDEE, W_0 and σ_W are estimated by maximum likelihood (ML: the values under which the observed weigh-ins are most probable), with the unknown true intakes integrated out, so the logged intake is never treated as exact.
- Start with this simple model as a baseline, and judge anything more elaborate against it. Its main simplification is a constant TDEE and a linear link between energy and weight, more than the independence of the errors.

Rasmus's request on top: remove every hard-coded number that has no stated reason.

## How the feedback maps onto the filter

The feedback's model is linear with normally distributed errors, so the integral in its likelihood has a closed form: the weigh-ins are jointly normal, with mean W_0 + (1/ρ) Σ (X_s − TDEE) and covariance σ_W² on the diagonal plus (c²/ρ²) Σ_{s≤min(t,u)} X_s² between days t and u (the intake errors pile up as a random walk). A Kalman filter is the standard way to compute exactly this likelihood, one day at a time, without building the full covariance matrix: the likelihood is the product of each weigh-in's prediction-error probability. The current filter already has this structure, with trend weight and maintenance as its state and intake error as its process noise.

So the filter stays as the engine. What changes is where each number in it comes from: estimated from the person's own data by ML, derived from a measured source, or removed with the rule it belongs to.

## What will change, number by number

| Today | Value | Becomes | Source |
|---|---|---|---|
| `completeDaySd` | 400 kcal | c · X_t, proportional to the day's logged kcal | c from the benchmark's errors after the 1.12 gram correction, combined into day totals (below) |
| `scatterKg`, `scatterNotMorningKg` | 0.7 / 1.2 kg | σ_W, and a second σ for weigh-ins not made in the morning, each estimated by ML | The person's own weigh-ins |
| `scatterPriorWeighIns`, scale range 0.5–3, gross-error limit 4 scatters, at least 4 weigh-ins per week, the 7-day window | 12 and others | Removed, together with `weigh-in-noise.ts`: ML estimates σ_W directly, so no separate scatter estimate needs shrinking, bounding or cleaning | — |
| Outlier rule: above 3 spreads, the weigh-in's variance is raised to the power of 4; `consistency` capped at 9 | 3, 4, 9 | Removed from the filter. A typo is caught where it is made: the weight screen asks for confirmation when a weigh-in falls outside the filter's prediction interval at a stated false-alarm rate | The rate is a product choice (how often an honest weigh-in may be questioned), stated as such |
| `driftSd` | 8 kcal/day | Removed. Maintenance moves with weight by the formula's own slope instead: M_t = M + k·(W_t − W_0), with k the derivative of the formula (Mifflin-St Jeor's 10 kcal/kg times the activity factor) | The formula the app already uses. This answers part of the feedback's reservation about a constant TDEE, and keeps the model linear |
| `priorShare` | 12% | Kept as a prior on maintenance (see the first decision), its spread built from two sourced parts: the formula's published error and the benchmark's long-run bias (90% range −8% to +7%) | The formula's commonly quoted accuracy (within about 10% for most adults); the benchmark |
| `incompleteOffsetSd`, `incompleteDaySd`, the "at least the typical day" rule | 600 / 700 kcal | B (the extra eaten on days that are not complete) and the spread of those days' intake are estimated by ML like σ_W | The person's own data |
| Water allowance: trigger, duration, size, 7-day windows, 4 complete days | 400 kcal, 10 days, 0.4 kg, 7, 4 | Removed from the baseline (see the second decision) | — |
| `KCAL_PER_KG` | 7700 | Kept as ρ, with a cited source and its known limits written down. It is not estimated: one person's data barely tells it apart from maintenance. An error in it biases maintenance by the deficit times that error, and not at all while weight holds | The common rule of thumb for fat tissue (about 3,500 kcal per pound) |

**c from the benchmark.** The benchmark measures single plates; the filter needs the error of a day's total. Without data on how errors within a day relate, plates are taken as independent: the day's relative error is computed by drawing days of plates from the benchmark's own residuals. The persistent part of the error needs no noise term, because maintenance is fitted in the app's own kcal and absorbs it. The benchmark's falling error from week (7.6%) to year (3.7%) is mostly that persistent part. Caveat: the benchmark is cafeteria food (Nutrition5k), so c is the photo error only, not forgotten snacks; the latter are what incomplete days model.

**How ML is computed.** Maintenance, B and W_0 are in the filter's state and are handled in closed form. Only the noise levels (σ_W, the other σ, the spread of incomplete days) are searched: on a log scale, by a few dozen runs of the filter, which is cheap on a phone for a year of days. The search has bounds, as any numerical search does; they are set wide enough never to bind, and a test checks that they do not.

**Known risk.** ML underestimates a variance from few observations, which makes the filter too sure of itself in the first weeks. The simulations will show how much. If it matters, the fix is restricted maximum likelihood (REML), which corrects for the estimated mean, not a hand-picked floor.

## Decisions (Rasmus, 2026-12-14: all four as recommended)

Every number that stays fixed carries a plain statement of where it comes from, so it can be questioned without guessing at the reasoning; well-known figures such as 7700 kcal/kg need no literature citation.

What is learnt from the person's data: the weigh-in noise (morning and other), the extra eaten on incomplete days and their spread, and, through the filter's state, maintenance and the starting weight. What comes from the benchmark: the daily relative intake error c and the long-run bias in the prior. What stays fixed, with its origin stated: ρ, the formula's slope and its accuracy, the false-alarm rate at entry (a product choice) and the search bounds (numerical only).

1. **A prior on maintenance, or pure ML.** The feedback estimates TDEE by ML alone. That gives no answer in the first days and a wild one in the first weeks, while spec.md promises a blend from the formula to the data. Recommendation: keep the formula as a prior for maintenance only (strictly, maximum a posteriori for maintenance and ML for the noise levels), with its spread sourced as in the table.
2. **Drop the water allowance from the baseline.** It is the most influential setting and the least sourced. Dropping it follows the feedback's "start simple", and the likelihood then shows whether the person's data needs it. The cost: in the sweep, a diet start without it gave a large error, but the simulated people's water shift is the same guess as the rule. Recommendation: drop it, then compare. If needed, return it as a model component with one size parameter estimated by ML or from glycogen physiology, not as a rule with a trigger.
3. **Typos at entry instead of in the filter**, as in the table. The alternative is a heavy-tailed noise model (Student-t), whose tail parameter is hard to estimate from one person's data. Recommendation: at entry.
4. **This replaces two items.** "Read the `consistency` figure off Rasmus's data" becomes reading the fitted σ_W and the likelihood of baseline against today's filter off the same export. "Source the water allowance and the formula's error share" is covered by decisions 1 and 2.

## How it is checked

- Simulated people whose noise is drawn from ranges different from what the filter is told: ML recovers σ_W and B, and the stated range of maintenance covers the truth about as often as it claims (around 95% for two standard errors).
- The sweep is rerun on the new model; architecture.md's settings table is rewritten to the new sources.
- Rasmus's export (outside the repo): log-likelihood of the baseline against today's filter, and the fitted σ_W, c and B. Only aggregate figures go into the repo.
- The app switches to the new filter only after these checks; until then the new model lives beside the current one in `packages/core`.

## Documents to change with it

spec.md (Calibration loop: method and what adapts to the person), architecture.md (calibration section and the settings table), DECISIONS.md (the decisions above), PLAN.md.

## Outcome

Done 2026-12-14, as decided, with one change from the plan.

- **The filter** (`packages/core/src/calibration.ts`) is the same three-unknown Kalman filter, now computing the feedback's model exactly and returning the log-likelihood. The morning and other-time weigh-in scatters are fitted by maximum likelihood (golden-section search on a log scale, about 4 ms for six simulated weeks). Maintenance follows weight by the formula's slope, which `plan.ts` reads off the formula one kilogram apart. B starts diffuse.
- **What turned out differently:** the spread of days that are not complete could not be fitted by maximum likelihood. A day's few hundred kcal move the weight by about 0.05 kg against a scatter of 0.7, so the search ran to the bottom of its range. It is taken instead from the spread of the person's own complete days: still the person's data, read where it can be seen.
- **Meal error** c = 0.45 from the benchmark's per-dish file (gemini-3.1-flash-lite, 80 plates, gram factor 1.1198, mean −0.10 removed). Days carry the sum of their meals' kcal squared (`DayIntake.kcalSquares`, built in `apps/mobile/src/features/plan.ts`), so the day's error adds up meal by meal and no meals-per-day number is needed.
- **Typos at entry:** `questionableWeighIn`, used by the weight screen with an Alert (three new strings, reviewed for $0.0068 against a $0.10 cap, no corrections).
- **Removed:** `weigh-in-noise.ts` and its test, the water rule, drift, the in-filter outlier rule, `consistency`, `scatterScale`, the scale bounds.
- **What the simplifications cost**, from the sweep (`scratch/calibration-sweep.md`): a simulated diet start with 1.5 kg of water lost is 384 kcal off with 15% coverage (159 kcal and 95% under the old water rule), and maintenance drifting 15 kcal a day for 16 weeks drops coverage to 70%. Elsewhere coverage is 92–99%. Both are on the plan's Later list, to be added back as model components if real data's likelihood asks for them.
- **Rasmus's export** of 2026-12-10 (a short export): the fitted morning scatter (the old setting was 0.7, and the old `consistency` pointed the same way); maintenance close to the old filter's; none of the weigh-ins would have been questioned at entry. Too short to compare water or drift.
- **Checked by** the core tests (146), the app's tests (178) and type checks in every package.
- **Drift kept (later the same day).** Rasmus reversed the drift's removal: a fixed number is fine where nothing better exists, as long as its reasoning is written out. It is back as `driftKcalPerDay` = 15, reasoned from how fast activity, seasons and a long deficit can move maintenance (architecture.md's table). With it, four months of real drift keep 93% coverage instead of 70%; the price is a standard error of about 110 kcal after six steady months instead of 54.
