# Open consistency findings

Findings from `/consistency` that haven't been resolved yet. Working notes — not a source of truth about anything, and not meant for anyone skimming the project. `/fix-consistency` works through this list.

Empty is the normal state. Anything sitting here long enough to feel permanent probably belongs in the resolved log as a deliberate choice instead.

---

Run of 2026-12-21 (agent, Claude Opus 5.5), over every tracked document outside `.hemvist/` and `transcripts/`, at be9bbf6. 20 findings, worst first.

## The app's own description contradicts itself or the code

1. **spec.md:41 — two opposite rules for asking for an ingredient list.** The bullet says a product with no list shows the note and button "every time it is logged until it has one (Rasmus, 2026-12-18: not answering once is not an answer)", then repeats the previous two sentences almost word for word and ends with "saving the meal without one completes it from the name and ends the asking for that product". The second version is the text from before 87fd024 ("Keep asking … every time it is logged until it has one (#15)"), which added the new sentence without removing the old one. architecture.md:117 and [plans/15](../plans/15-ask-for-ingredient-lists-and-redo-old-products.md) agree with "every time". Fix: delete the last two sentences of the bullet ("A product completed from its name alone is completed again … ends the asking for that product.").

2. **DECISIONS.md has no entry after 2026-12-14, though several calls of the kind it is for were made since.** Missing, each with who and why already written elsewhere:
   - 2026-12-18, Rasmus: finished tasks are merged without asking, replacing the core's rule (AGENTS.md:15, commit fbe8371).
   - 2026-12-18, Rasmus: estimated vitamins and minerals scaled by 1/0.75 (spec.md:42 "Rasmus's decision", [#13](../plans/13-scale-estimated-micronutrients.md)).
   - 2026-12-18, Rasmus: keep asking for the ingredient list every time until there is one ([#15](../plans/15-ask-for-ingredient-lists-and-redo-old-products.md)).
   - 2026-12-19, Rasmus: meal view shows amounts only; NNR comparison is a running week-so-far tally that counts every logged day ([#16](../plans/16-nutrition-stats-per-meal-and-ingredient.md)).
   - 2026-12-19, Rasmus (part on the agent's proposal): recipe from a pasted URL only, screenshots as fallback, servings as the unit ([#18](../plans/18-recipe-from-url.md)).
   - 2026-12-19, Rasmus: the weight screen shows a fitted straight line instead of the Kalman filter's trend ([#19](../plans/19-weight-trend-regression.md)).
   Fix: add these entries, newest first, each pointing at its plan and the spec/architecture section.

3. **spec.md:148 — a calibration rule that was removed is still described.** "the calibration down-weights the weight trend for about ten days after the daily intake changes by more than a few hundred kcal." That water allowance was removed on 2026-12-14 (architecture.md:228, DECISIONS.md 2026-12-14 maximum-likelihood entry, [plans/5](../plans/5-calibration-water-component.md) "The water rule that was removed") and replaced by the glycogen-water component, which spec.md:124 already describes. Fix: replace the sentence with one saying the swing is modelled as glycogen water driven by carbohydrate (see Method), so it is not read as fat gained or lost.

4. **architecture.md:234 — `mealErrorShare` row says typed and barcode meals get the photo's share.** "typed and barcode meals get the same share, which overstates their error." Since [#8](../plans/8-calibration-meal-error-by-amount-source.md) they get `weighedErrorShare` and `packagedErrorShare` (the rows just below, architecture.md:220, DECISIONS.md 2026-12-14). Fix: drop that clause, or say the share applies to amounts judged from a photo.

5. **spec.md:174 — says products seldom have vitamins and niacin is known only for Livsmedelsverket foods.** "Open Food Facts products seldom list vitamins, so a week heavy on products shows fewer of them; niacin is known only for Livsmedelsverket's foods." Since [#12](../plans/12-week-review-dish-coverage.md)/[#14](../plans/14-complete-products-from-ingredient-lists.md) every product is completed with the full vector by estimate (spec.md:39, architecture.md:117), niacin included (spec.md:40 reports niacin estimates). Fix: say products' missing values are estimated (spec: Packaged goods), so a product-heavy week is judged on rougher figures, not fewer.

6. **architecture.md:290 — "The chosen language is not saved yet; that arrives with the settings table."** The language is saved: `apps/mobile/src/app/_layout.tsx:12-21` applies the saved language at start, and architecture.md:12 itself lists "saved language". Fix: delete the sentence.

7. **architecture.md:234, 244, 245 — the sweep effects quoted in the table no longer match `scratch/calibration-sweep.md`.** `mealErrorShare` at half: table says coverage 90% as assumed and 84% at the low-carbohydrate start; the sweep gives 94% and 89%. `waterKg` at half/double: table says the low-carb start is off by 140–204 kcal, covered 91–99%; the sweep gives 232 / 149 kcal and 92% / 100%. `waterDays`: table says 88% at half, 93% at double; the sweep gives 87% and 98%. (The other rows and architecture.md:251 match.) Fix: rerun `pnpm --filter @scc/core calibration:sweep` and copy the numbers from that run, or point the column at the sweep file rather than restating it.

8. **spec.md:39 — "Estimating from the name … is the only source" contradicts the same bullet.** The bullet's own earlier sentence, and spec.md:41, say the estimate is made from the name *and* the printed ingredient list when there is one. The sentence was written before #14. Fix: "Estimating by the model (from the name and the list) is the only source: linking a product to a matching database food for its values is not done."

## Indexes, names and links

9. **architecture.md:44, 57, 165–170, 321 — the lists of ports and of what OpenRouter does cover only part of it.** `ports.ts` is described as "vision model, food database, recipe decomposer, recipe reader" and the swap points list five; ports.ts also defines `FoodLinker`, `NutrientEstimator`, `PortionEstimator`, `RecallModel`, `LabelReader` (listed), `LeftoversEstimator`, `ActivityReader` and `WeekReviewer`. `openrouter.ts` is described as "VisionModel + RecipeDecomposer over one HTTP call each", while `OpenRouterModel` implements eleven interfaces. The External services row for OpenRouter says "Recognizing photos, decomposing dishes; the benchmark", leaving out linking, estimates, labels, recipes, leftovers, activity, the week's advice and the translation review. Fix: either list them all once (the swap-points list is the natural home) or mark the short lists as examples.

10. **architecture.md:80, 326 — package count.** "The three top-level code folders" is followed by a four-row table, and Tooling says "the three folders are packages … (`@scc/core`, `@scc/mobile`, `@scc/food-import`)", while the workspace has five: `@scc/providers` and `@scc/model-bench` too. The tree (architecture.md:55, 69) also draws `providers/` under `core/` and `model-bench/` under `food-import/`. Fix: name all five packages; fix the tree glyphs.

11. **Plan files not named after their items.** #3's plan is `plans/1-calibration-by-maximum-likelihood.md` (DONE.md:22), and #1's — the dropped item whose own plan this is — is the unnumbered `plans/read-the-calibration-consistency-figure-off-rasmus.md`, while DONE.md:24 points #1 at the other file. PLAN.md:14 (#11) also links `plans/1-…`. The core's rule is a plan file named after its item's number. Fix: with `links.py`, rename `plans/1-calibration-by-maximum-likelihood.md` → `plans/3-calibration-by-maximum-likelihood.md` and `plans/read-the-calibration-consistency-figure-off-rasmus.md` → `plans/1-read-the-calibration-consistency-figure-off-rasmus.md`, and point DONE.md:24 at the latter. (#21 appears nowhere, in documents or the log; numbers are never reused, so that needs nothing unless it was meant to exist.)

12. **plans/read-the-calibration-consistency-figure-off-rasmus.md:5 — broken anchor.** Links `architecture.md#where-the-calibration-settings-come-from`; the section is now "Where the calibration numbers come from". The commit hook checks files, not anchors. Fix: change the anchor to `#where-the-calibration-numbers-come-from`.

13. **scratch/calibration-sweep.md:3 — old plan path.** Names `plans/calibration-meal-error-by-amount-source.md`, now `plans/8-calibration-meal-error-by-amount-source.md`. The sweep script likely writes this header, so fix it where the header is generated as well, or the next run brings it back.

## The repo against its own process rules

14. **"The owner" instead of a name, and no people profiles.** The core says to refer to people by name, never as "the owner", and to keep a profile per contributor in `people/<name>.md`. PROJECT.md:5, 7, 13, AGENTS.md:10, spec.md:3 and 212, architecture.md:316 and 359, and tools/model-bench/README.md say "the owner"; most of the repo says Rasmus. There is no `people/` folder, though DONE.md and the plans name a second user (Rasmus's wife) and family on the preview channel. Fix: name Rasmus in those places (PROJECT.md is in the preload, so rerun `sync_agent_context.py`), and add `people/rasmus.md` with his role (product manager and architect, decides architecture, wants the how and why explained) — what goes in it is his call.

15. **DECISIONS.md:28, 30 — superseded entries not marked.** The 2026-12-13 and 2026-12-12 entries on weigh-in scatter point at `core/weigh-in-noise.ts` and "Where the calibration settings come from", both gone; the 2026-12-14 entry says it supersedes them, but a reader of those lines alone cannot tell. Fix: append "Superseded 2026-12-14 (maximum likelihood)" to each.

16. **Plans 1, 5, 6, 7, 8 and the unnumbered #1 plan have no `Scope:` line**, which the core asks of every plan file. They predate the rule; all are `project`. Fix: add `Scope: project` to each, or record in the resolved log that plans finished before the rule are left as they are.

## Small

17. **spec.md:141 — the pace-line sentences are there twice, verbatim.** Fix: delete the second copy.

18. **spec.md:302–303 — "GDPR applies from day one for any hosted data." sits under Export**, after the paragraph about the version line in Settings; it belongs with the Privacy bullets (spec.md:292–294). Fix: move it there.

19. **spec.md:119 — "compare it with intake over a rolling window".** The method (spec.md:124) is a Kalman filter over the whole history, with no window. Fix: "compare it with intake to infer …", dropping the rolling window.

20. **architecture.md:300 — "It works in three steps:" is followed by four** (`prepare`, `run`, `score`, `report`). Fix: "four steps", or drop the count.
