# #45 Pieces and portions are one thing with a unit word

Scope: project

Rasmus (2026-12-23): why two abstractions for portions and pieces? What is counted is counted in pieces, and without pieces it is portions; for the app and the database it should be one and the same, with the unit that applies saved. It showed on four toffees from a recipe of 75: saved as "1 portion, 24 g".

The database already holds one thing (the unit's word and the weight of one). The difference is in the app: a portion had no weight field, switching the word reset the count to one, typed grams behaved differently, and a recipe's item was always counted in the recipe's servings, also when the words counted pieces.

## What changes

One row for both: count, unit word, weight of one, total. Switching the word changes only the word. Typed grams set the weight of one while a single food's count is one, else the count follows. A recipe's dish whose pieces were counted is counted in them.

## Outcome

