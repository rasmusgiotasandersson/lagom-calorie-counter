# DECISIONS.md

The calls that shape this project, newest first: when, who made the call, what was decided, why, and where the substance and the change live. Who is named: a person; a person, on an agent's proposal; or an agent alone, which a person then ratifies or reverses. The rules are in `.hemvist/AGENTS.md`.

<!-- One line each:
- **YYYY-MM-DD** · Ada, on Claude's proposal · What was decided, in a sentence. Why: the reason that tipped it, in a sentence. → Document section, commit
-->

- **2026-12-14** · Rasmus, on Claude's proposal (from feedback Rasmus brought) · Calibration becomes a maximum-likelihood fit: weigh-in noise and the incomplete-day terms are learnt from the person's data, the daily intake error is set from the benchmark, the water rule, maintenance drift and in-filter outlier rule are removed, maintenance keeps the formula as its prior, typos are caught at entry, and every number left fixed states where it comes from. Why: the old settings were guesses with no stated source, and the ones that matter most can be identified from the person's own data or measured in the benchmark. → [plans/calibration-by-maximum-likelihood.md](plans/calibration-by-maximum-likelihood.md)

- **2026-12-14** · Rasmus, on Claude's proposal · Each day gets its own plain daily target from the current maintenance estimate; a past day is judged by the target it had, and what past days left over or ate above is shared by today and the days left. Replaces freezing the week's target at the week's first open. Why: the freeze ran before the morning weigh-in on a week start (Monday's target came out 190 kcal low), and re-working the whole week at the newest estimate would let one weigh-in swing the last day's target by several hundred kcal. → spec.md, Weekly budget; architecture.md, How the plan is made (`core/budget.ts`, `day_targets`)

- **2026-12-14** · Rasmus · A photo waits on the compose screen for words until Estimate is pressed, instead of going straight to the model (the call made 2026-12-08, ce5f8b5). Why: a description written before the call lets the one call see both photo and words, which beats correcting afterwards with a second paid Update. Costs one tap per photo. → spec.md, Core user flow; `apps/mobile/src/app/review.tsx`
- **2026-12-13** · Rasmus · The weigh-in scatter in calibration is read from a straight line fitted to each week's weigh-ins, not from how surprised the filter was. Why: it is model-free, so a misjudged intake cannot pass for a noisy scale, and it did slightly better on every simulated kind of person. → architecture.md, Calibration (`core/weigh-in-noise.ts`)

- **2026-12-12** · Rasmus, on Claude's proposal · Only the weigh-in scatter in calibration adapts to the person (scaled by how surprising their own weigh-ins are, shrunk toward the set value); the other noise settings stay fixed and are documented as guesses where unsourced. Why: the sweep showed a wrong scatter hurts coverage most and is visible in one person's data, while the rest barely matter or cannot be identified from weeks of one person's data. → architecture.md, Calibration and "Where the calibration settings come from"
