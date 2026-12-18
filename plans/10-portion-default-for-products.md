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
