# DECISIONS.md

The calls that shape this project, newest first: when, who made the call, what was decided, why, and where the substance and the change live. Who is named: a person; a person, on an agent's proposal; or an agent alone, which a person then ratifies or reverses. The rules are in `.hemvist/AGENTS.md`.

<!-- One line each:
- **YYYY-MM-DD** · Ada, on Claude's proposal · What was decided, in a sentence. Why: the reason that tipped it, in a sentence. → Document section, commit
-->

- **2026-12-29** · Rasmus · The calorie history groups the days into weeks and sets each week's average intake against the week's average plain target, the one place that target shows; each day keeps its adjusted one. To try. Why: a week is judged by its average target, a day by what was aimed at. → spec.md, Calorie history
- **2026-12-29** · Rasmus · The daily target shown or compared with is always the one adjusted for the week, never the plain one. Why: two different numbers were given as the daily target. → spec.md, Weekly budget
- **2026-12-27** · Rasmus · How long a deviation of the scale lingers (φ) stays fitted to each person, not fixed at a typical value as Claude had proposed. Why: nobody knew what the typical value was; published weights have since shown that people differ, and fixing it gains nothing. → [the calibration on published data](scratch/calibration-on-published-data.md)
- **2026-12-26** · Rasmus · The weight screen shows how fast body tissue is gained or lost, water and the like removed, explained for those who want it and not put in front of everyone. Why: that is what the person wants to know, and the detail would confuse normal users. → spec.md, Calibration loop
- **2026-12-26** · agent alone · The rate is a slope fitted with the learnt water and lingering deviation, not the calibration filter's change. Why: the food log's calories cannot mislead it; the filter is more accurate when logging is honest. → [plan 53](plans/53-the-weight-screen-shows-the-rate-of-tissue-change.md)
- **2026-12-26** · Rasmus · Whatever the method, what the weight screen tells the user is the best estimate of a single slope over the period, with error bars or the like. Why: a slope is what is communicated to users; how it is computed and worded is open. → [plan 52](plans/52-compare-a-slope-fitted-with-the-model-s-noise-levels.md)
- **2026-12-25** · Rasmus · Intake history is shown as daily bars against the daily target, with an average line. Why: seeing how days compare with the target over time. → spec.md, Calorie history
- **2026-12-25** · agent alone · The average is one figure for the chosen period, over days ticked complete only. Why: an unfinished day would pull it down, and calibration leaves such days out too. → spec.md, Calorie history

- **2026-12-24** · Rasmus · The unit of a spread is a thin layer on a slice of bread (about 5 g), of cheese one thin slice. Why: a unit is only practical if it is the amount one adds at a time. → spec.md, Core user flow

- **2026-12-24** · Rasmus · A meal has a name ("skinkmacka") and an amount that can be stepped as a whole, not only item by item. Why: a list of ingredients is not what was eaten, and changing how much means changing every row. → spec.md, Core user flow

- **2026-12-23** · Rasmus · The model settles pieces or portions, with no switch in the app; a portion is the producer's serving, else a usual helping. Why: a switch that only renames confuses, and a portion that is just whatever was on the plate means nothing. → spec.md, Core user flow

- **2026-12-23** · Rasmus · Pieces and portions are one thing, a count times what one weighs, with the word saved. Why: two ways of counting the same thing behaved differently and lost a count of four toffees. → spec.md, Core user flow

- **2026-12-23** · Rasmus · With a photo, only a standardized product keeps a known size; without one, the known size is used. Why: a Snickers is always the same, while cooked food, fruit and cakes are judged better from the picture and no size can be hard-coded. → spec.md, Remembering amounts

- **2026-12-23** · Rasmus · The model estimates every amount; a food or ingredient the user adds is estimated from the photo too. Why: a fixed starting value put 100 g of cheese on a family member's sandwich. → spec.md, Core user flow

- **2026-12-23** · Rasmus · Today has one button, Log, in place of take a photo, choose, scan and write. Why: they all led to the same meal screen, and choosing a photo from Today missed the photos the app keeps. → spec.md, Core user flow

- **2026-12-23** · Rasmus · A piece weight known from before is used only when it lies within the range the model estimates, or the food is clearly the same standardized product. Why: every bakery and home baker has its own size, so the same kind of bake says nothing about the weight. → spec.md, Remembering amounts

- **2026-12-22** · Rasmus, on Claude's proposal · Everything can be done at any time on the meal screen, but only what is needed shows: inputs fold once there are items, photos are chosen in a sheet, hint texts are gone. Why: showing every control at once confused even Rasmus, who had asked for the one flow. → spec.md, Core user flow

- **2026-12-22** · Rasmus, on Claude's report · A photo taken with the camera in the app is kept for 48 hours even when no meal is saved. Why: the point of the row of recent photos is to get back a picture already taken, and it is gone after the same short time as other photos. → spec.md, Core user flow

- **2026-12-22** · Rasmus, on Claude's proposal · Logging is one screen whose parts are all optional and always there, and the app offers its own recent camera photos instead of saving them to the gallery. Why: controls came and went with how a meal had been entered, and the gallery would have kept the photos for good. → spec.md, Core user flow; architecture.md, How a meal flows through the code

- **2026-12-22** · Rasmus, on Claude's proposal · Feedback from the app goes through a small relay of our own on Cloudflare into issues in a private GitHub repository. Why: it needs no account of the sender and keeps the token out of the app, and reports may hold private matters. → spec.md, Feedback; architecture.md, Feedback

- **2026-12-21** · Claude, on Rasmus's report · Nutrition values the user gives (pasted, typed or in a screenshot) are logged as they stand, as a product of their own. Why: they were silently thrown away, so a food with published values but no database entry or weight could not be logged. → spec.md, Core user flow

- **2026-12-21** · Rasmus · Conversations leave this repository and its history and stay on this computer, backed up to a private repository of their own on GitHub; the repository is prepared to be made public, which stays his switch. Why: everything that matters from a conversation goes into the files, and conversations are where private matters slip out. The rule is Hemvist core's (#53 there). → `.gitignore`, `transcripts/`
- **2026-12-14** · Rasmus · Each finished package of app changes is published over the air to the `preview` channel without asking, once tests and typecheck pass. Why: fast feedback and iteration beat caution, also for the family members on that channel. → AGENTS.md, project-specific rules

- **2026-12-14** · Rasmus, on Claude's proposal · A meal's error in calibration depends on where its amounts came from: photo 0.40, words 0.30, a weight given for a food from the tables 0.10, a packaged product 0.05; a typed weight counts as weighed. Why: a weighed amount or a package is nearly exact, and the label's own deviation is a steady bias that maintenance absorbs, so giving such meals the photo's error made calibration learn more slowly than the data allows. → [plans/8-calibration-meal-error-by-amount-source.md](plans/8-calibration-meal-error-by-amount-source.md); architecture.md, Calibration

- **2026-12-14** · Rasmus, on Claude's proposal · The formula's error in calibration is split into the resting rate's (9%) and the activity factor's (13%), each from the literature, instead of a round 10% for the whole; the prior's spread becomes about 16%. Why: 10% fits the resting rate alone, and the activity factor judged from a few answers adds the larger error. → [plans/7-calibration-formula-error-in-two-parts.md](plans/7-calibration-formula-error-in-two-parts.md); architecture.md, "Where the calibration numbers come from"

- **2026-12-14** · Rasmus, on Claude's proposal · Calibration models a lingering deviation of the scale (AR(1), its spread and persistence fitted by maximum likelihood) as part of the model, rather than adding it only once a test finds correlation. Why: 16 days cannot find a correlation that matters (a simulated test finds φ = 0.5 in 15–39% of cases), and leaving real lingering out cost coverage (86% at φ = 0.9) while including it costs little when there is none. → [plans/6-calibration-lingering-weigh-in-noise.md](plans/6-calibration-lingering-weigh-in-noise.md); architecture.md, Calibration

- **2026-12-14** · Rasmus, on Claude's proposal · Calibration models glycogen water: carbohydrate drives it (not energy), its size is learnt from the person's weigh-ins from a physiological prior of 1.5 ± 0.75 kg, and gut content is folded into it. Why: without it, simulated people at a low-carbohydrate diet start are 438 kcal off with 7% coverage; with it, 179 kcal and 95%. → [plans/5-calibration-water-component.md](plans/5-calibration-water-component.md); architecture.md, Calibration

- **2026-12-14** · Rasmus, on Claude's proposal · The error of a logged meal in calibration is 0.40 of its kcal, not 0.45. Why: every measure of the benchmark's spread but one gives 0.39–0.40, and the one at 0.45 is raised by two plates the model misjudged two- to threefold. → architecture.md, "Where the calibration numbers come from"; `core/calibration.ts`

- **2026-12-14** · Rasmus, on Claude's proposal · Maintenance keeps a drift (a random walk of 15 kcal/day per day) for every reason other than weight, reversing its removal earlier the same day; a fixed number is fine where nothing better exists, as long as its reasoning is written out. Why: a constant maintenance was the feedback's own main reservation, and in simulation it left the stated range covering the truth 70% of the time over four months of real drift (93% with it). → architecture.md, "Where the calibration numbers come from"; `core/calibration.ts`

- **2026-12-14** · Rasmus, on Claude's proposal (from feedback Rasmus brought) · Calibration becomes a maximum-likelihood fit: weigh-in noise and the incomplete-day terms are learnt from the person's data, the daily intake error is set from the benchmark, the water rule, maintenance drift and in-filter outlier rule are removed, maintenance keeps the formula as its prior, typos are caught at entry, and every number left fixed states where it comes from. Supersedes the entries of 2026-12-12 and 2026-12-13 on the weigh-in scatter. Why: the old settings were guesses with no stated source, and the ones that matter most can be identified from the person's own data or measured in the benchmark. → [plans/1-calibration-by-maximum-likelihood.md](plans/1-calibration-by-maximum-likelihood.md)

- **2026-12-14** · Rasmus, on Claude's proposal · Each day gets its own plain daily target from the current maintenance estimate; a past day is judged by the target it had, and what past days left over or ate above is shared by today and the days left. Replaces freezing the week's target at the week's first open. Why: the freeze ran before the morning weigh-in on a week start (Monday's target came out 190 kcal low), and re-working the whole week at the newest estimate would let one weigh-in swing the last day's target by several hundred kcal. → spec.md, Weekly budget; architecture.md, How the plan is made (`core/budget.ts`, `day_targets`)

- **2026-12-14** · Rasmus · A photo waits on the compose screen for words until Estimate is pressed, instead of going straight to the model (the call made 2026-12-08, ce5f8b5). Why: a description written before the call lets the one call see both photo and words, which beats correcting afterwards with a second paid Update. Costs one tap per photo. → spec.md, Core user flow; `apps/mobile/src/app/review.tsx`
- **2026-12-13** · Rasmus · The weigh-in scatter in calibration is read from a straight line fitted to each week's weigh-ins, not from how surprised the filter was. Why: it is model-free, so a misjudged intake cannot pass for a noisy scale, and it did slightly better on every simulated kind of person. → architecture.md, Calibration (`core/weigh-in-noise.ts`)

- **2026-12-12** · Rasmus, on Claude's proposal · Only the weigh-in scatter in calibration adapts to the person (scaled by how surprising their own weigh-ins are, shrunk toward the set value); the other noise settings stay fixed and are documented as guesses where unsourced. Why: the sweep showed a wrong scatter hurts coverage most and is visible in one person's data, while the rest barely matter or cannot be identified from weeks of one person's data. → architecture.md, Calibration and "Where the calibration settings come from"
