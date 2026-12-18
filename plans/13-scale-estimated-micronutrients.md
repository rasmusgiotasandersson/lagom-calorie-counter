# Scale estimated vitamins and minerals so their totals are right

Scope: project

## What it is about

The model's estimates of vitamins and minerals are centered for a typical food but summed come to about 75% of the real total (spec: Nutrition model, "Bias", 2026-12-18: 0.75 on 200 database foods, name only and with label values; 0.72 against 99 product labels). The week in review adds amounts up, so every estimated vitamin and mineral reads low there. Rasmus asked for the correction to be applied (2026-12-18).

## What will change

`OpenRouterModel.estimate` multiplies the 18 vitamin and mineral values it returns by 1/0.75, about 1.33, one factor for all of them. Energy, macronutrients, fibre, fat classes and salt are untouched: the bias was tested only on vitamins and minerals. Every estimate passes through it: foods missing from the database and products completed from their names (#12).

One factor rather than one per nutrient, because the per-nutrient totals rest on 6 to 186 values each and are dominated by a few rich foods; the median over nutrients, 0.75, held in all three tests.

## How it will be checked

A test that the factor is applied to the micronutrients and to nothing else. Not re-measured against the live model: the same 200 foods would show the factor by arithmetic, not by test.

## Open

Estimates saved before this change (foods and products already completed) stay as they were. A typical food now reads about a third high, since its median was already right; the sums are what the week review uses.

## Outcome

Applied as planned: `MICRONUTRIENT_FACTOR = 1 / 0.75` in `parseEstimates`, applied to the 18 vitamins and minerals only; tests and typecheck pass. The existing estimate test had to change its expected vitamin C. Not re-measured against the live model.
