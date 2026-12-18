# Week review: a dish keeps its nutrients when one ingredient lacks them

Scope: project

## What it is about

Rasmus's week in review (2026-12-18) listed nearly every vitamin, mineral and fatty-acid figure under "too few values in the logged foods", and judged only salt and saturated fat. His wife's week, from the same app, judged them all.

`weekSummary` (core/week-review.ts) takes each logged item whole: a dish counts for a nutrient only if every one of its ingredients has a value for it (`incomplete` from `sum`). A packaged product from Open Food Facts or a label states about nine nutrients, so one such ingredient (peanut butter, cream, a frozen pizza) removes the whole dish from every vitamin. Rasmus eats mostly dishes; his wife logs plain database foods, which carry full vectors. The nutrient is then shown only if foods with a value cover 80% of the energy, which dishes dropped this way never allow.

This was read from the code, not measured on Rasmus's own data, which is on his phone.

## What will change

Rasmus's instruction (2026-12-18): every logged food should cover every tracked nutrient, from the database where possible, otherwise estimated by the model from the name and weights. Plain foods already do. Products do not, so:

- `Product.estimated` and `completeProducts` (core/products.ts): the model estimates, per 100 g, what the label leaves out; the label's values stand; the estimated nutrients are listed and stored (`products.estimated`).
- Completed when a meal is saved and, for products logged before this, when the week in review is opened.
- The week review's logic stays as it is. A first idea, judging dishes ingredient by ingredient and scaling up for what is missing, was dropped before it was committed: it hides the gap instead of closing it.

## How it will be checked

Tests of `completeProducts` (label values stand, estimated ones listed and sodium derived, asked once per product, nothing changes when the call fails or there is no estimator); typecheck; all suites. Not tried against the live model or on a phone.

## Open

Database first: a product could take its missing values from a matching bundled food (peanut butter for a peanut-butter product) instead of an estimate from the name. That needs a linking call per product and was not built. The estimate from the name alone can be rough for vitamins (spec: Nutrition model, 38-66% within 25%).

## Outcome

Built as described: `completeProducts`, the `estimated` field and column (the last migration, after `serving_amount`), completion on saving a meal and on opening the week in review. Tests and typecheck pass; not run against the live model or on Rasmus's phone. The branch sits on top of the portion work (#10), which is not yet on the main branch, so that preview updates carry both.
