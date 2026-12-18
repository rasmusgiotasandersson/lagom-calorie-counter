# Week review: a dish keeps its nutrients when one ingredient lacks them

Scope: project

## What it is about

Rasmus's week in review (2026-12-18) listed nearly every vitamin, mineral and fatty-acid figure under "too few values in the logged foods", and judged only salt and saturated fat. His wife's week, from the same app, judged them all.

`weekSummary` (core/week-review.ts) takes each logged item whole: a dish counts for a nutrient only if every one of its ingredients has a value for it (`incomplete` from `sum`). A packaged product from Open Food Facts or a label states about nine nutrients, so one such ingredient (peanut butter, cream, a frozen pizza) removes the whole dish from every vitamin. Rasmus eats mostly dishes; his wife logs plain database foods, which carry full vectors. The nutrient is then shown only if foods with a value cover 80% of the energy, which dishes dropped this way never allow.

This was read from the code, not measured on Rasmus's own data, which is on his phone.

## What will change

In `weekSummary`, a dish is taken ingredient by ingredient (each with the grams eaten), the same way a plain food is: an ingredient without a value for the nutrient is left out of both the amount and the energy that counts as known, and the existing 80% rule and scaling up to all the energy then apply across ingredients instead of across whole dishes. The dish still gets the credit as the source ("Mest från: Köttgryta...").

Nothing else changes: item and meal totals elsewhere keep showing lower bounds.

## How it will be checked

A test with a dish of three ingredients, one of them a product without vitamin C: the nutrient is judged, from the two ingredients that have it, scaled to the dish's energy, and the dish is named as a source. Existing tests, typecheck.

## Open

Scaling assumes the ingredients without a value are like those with one, as the week review already does for whole items; for a vitamin that sits mostly in the missing ingredient the figure is off. The alternative, filling a product's missing nutrients once with a model estimate, is a larger change to the spec's "unknown, never zero" and is left for Rasmus to decide.
