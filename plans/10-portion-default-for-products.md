# Portion default for packaged products

Logging from a barcode or package defaults to the whole package (`packageAmount`), with no portion shown. It should default to one portion.

## What will change

- `Product` gets `servingAmount` (in `basis` units), read from Open Food Facts (`serving_quantity`) and from a label's "per portion" figure, stored in a new `products.serving_amount` column.
- A single function in core, `defaultPortion(product)`, gives the amount to log: the serving, else the piece weight, else a guess (about 250 kcal worth, rounded, never more than the package; a drink or single-serve package under the cap stays whole).
- The scan flow and the package-reading flow use it instead of `packageAmount` where the user has not stated a count.

## How it will be checked

Unit tests for `defaultPortion`, the OFF parser and the label path; typecheck; full test suite.

## Needs deciding

The guess is a deterministic calorie-density rule, not a model call. A model guess is possible later if the rule proves poor.

## Outcome

Done as planned. `Product.servingAmount` (migration adds `products.serving_amount`) comes from Open Food Facts' `serving_quantity`/`serving_size` or a per-portion label; `defaultPortion` in core gives serving, else piece weight, else a guess of about 250 kcal capped at the package; `review.tsx` uses it for scanned products. Products already stored on the phone have no serving until they are fetched again, so they get the guess. The guess is a calorie-density rule, not a model call. Tests added in core and providers; typecheck and all suites pass.

The calorie-density guess logged 150 g of barbecue sauce (Rasmus, 2026-12-17). A portion depends on what the food is, so the guess moved to the model: `PortionEstimator` asks once per product for one helping, kept as `servingAmount`; the calorie rule remains only as the offline fallback. Not tested against the live model.

A guess of 250 kcal was still too much (Rasmus): defaults err small, the fallback is 100 kcal, the model is told to give the small end of a helping, and its answer is capped at 150 kcal worth.
