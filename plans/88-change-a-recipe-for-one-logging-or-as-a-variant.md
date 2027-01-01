# #88 Change a saved recipe for one logging, or as a variant

Scope: project

## What this is about

Changing a recipe's ingredients while logging also changes the saved recipe from then on. Rasmus, 2027-01-01: it must be possible to change it for one logging only, or to make a new variant with a name that tells the two apart.

## What will change

- Saving a meal where a saved recipe's ingredients were changed asks: only this time, change the saved one, or save as a new variant with its own name.
- My products and recipes gets Save as new variant, for a recipe and a product.

## How it is checked

Tests with made-up figures against the real database code; typecheck and the tests.
