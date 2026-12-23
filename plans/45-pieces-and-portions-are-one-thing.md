# #45 Pieces and portions are one thing with a unit word

Scope: project

Rasmus (2026-12-23): why two abstractions for portions and pieces? What is counted is counted in pieces, and without pieces it is portions; for the app and the database it should be one and the same, with the unit that applies saved. It showed on four toffees from a recipe of 75: saved as "1 portion, 24 g".

The database already holds one thing (the unit's word and the weight of one). The difference is in the app: a portion had no weight field, switching the word reset the count to one, typed grams behaved differently, and a recipe's item was always counted in the recipe's servings, also when the words counted pieces.

## What changes

One row for both: count, unit word, weight of one, total. Switching the word changes only the word. Typed grams set the weight of one while a single food's count is one, else the count follows. A recipe's dish whose pieces were counted is counted in them.

## Outcome

Built as planned (2026-12-23), with no change to what is stored. The portion summary text of its own is gone, and a portion's weight has its screen-reader label (translations reviewed, $0.0056). A weight set on portions is not taught to a product as its piece weight. The toffee logging was saved as one portion of 24 g; the resolution reproduced from the model's answers gives 5.8 g servings, so the one portion most likely came from switching the word, which then reset the count. All tests pass; not tried on a phone.
