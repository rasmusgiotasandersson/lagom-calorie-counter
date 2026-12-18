# Complete a product's missing nutrients from its ingredient list

Scope: project

## What it is about

A product's label states about nine nutrients; the rest (vitamins, minerals, fat classes) is now filled in by a model's estimate from the product's name (#12), which tested at 44% of values within 25% of the label (spec: Nutrition model). Rasmus's idea (2026-12-18): use the ingredient list, matched to Livsmedelsverket and USDA foods, and ask the user to photograph the list when it is missing.

## Why it should work better

EU rules (Regulation 1169/2011) make the list mandatory, in descending order of weight at manufacture; the share of an ingredient named or pictured on the front must be stated (QUID, in percent); added vitamins and minerals are listed as ingredients; and the nutrition table (energy, fat, saturated fat, carbohydrate, sugars, protein, salt) is mandatory too. So:

- The order and printed percentages bound the weights of the ingredients, and the table's macros can pin them further: the ingredient weights that make the matched foods' macros agree with the table's. That is a fit with a known answer to compare against, not a guess.
- The ingredients are matched to database foods, whose vectors are complete; the product's micronutrients are the weighted sum.
- Fortification (the largest bias found, vitamin D and B12 in plant drinks and cereals) shows in the list ("vitamin D", "calcium carbonate"); the amount is not stated, but the list says it is there, which a name never does.

## What already exists

Photographed ingredient lists are broken down into database foods today, but only when the photos show no nutrition table (suggest-meal.ts, `printed`). With a table the list is stored and unused. Open Food Facts' `ingredients_text` is not fetched. An unknown barcode already asks for photos of the package; a known product with sparse nutrients does not.

## What will change

1. Fetch `ingredients_text` with the product from Open Food Facts; keep the list on the product as photographed ones are.
2. Completion (`completeProducts`) uses the list when there is one: ingredients broken down and linked with the dish path, weights from order and printed percentages, checked against the label's macros, micronutrients summed from the linked foods. The name-only estimate stays as the fallback.
3. When a product has no list and sparse nutrients, offer photographing the ingredient list (in the review screen, as for an unknown barcode), once, and skippable.

## How it will be checked

First as a test, before any app change: the 99 Swedish products of the 2026-12-18 test, with their OFF ingredient lists where present, comparing the completed vitamins and minerals with the labels as before (name-only estimate 44%, database first 48%). Capped spend, stated before the run. Built only if it clearly beats those.

## Open

How good the weights are from order alone (the model's guess within the order); whether the macro fit is worth its complexity; what share of products have a usable list in OFF.

## Outcome

Tested before building, 2026-12-18, on the 91 products of the earlier test that have an Open Food Facts ingredient list ($0.27 in all; spec: Nutrition model, "Ingredient lists"). The design proposed above, breaking the list into ingredients and summing linked database foods, did worse than the name alone (30% of values within 25% against 42%): it cannot see added vitamins and minerals, which most of these products have (57 of 91), and giving the label's macronutrients as constraints did not help (31%). What won was giving the estimator the name and the list together: 52%, vitamins 49%, with no extra call.

Built: `ingredients_text` is read from Open Food Facts into `Product.ingredients`; `completeProducts` sends the list (first 600 characters) with the name. Not built: asking the user to photograph the list when a product has none, which is #15. The scaling of #13 stays at 1.33; with a list the totals tested at about 82% of the real ones, so they now read slightly high. Products already completed from their name alone are not redone.
