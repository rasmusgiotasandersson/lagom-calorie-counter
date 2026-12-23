# #46 A recipe that makes pieces is counted in them

Scope: project

Rasmus (2026-12-23): a toffee recipe says it makes about 75; the model should pick that up and, with the summed ingredients, work out what each toffee weighs and holds, so that he only logs how many he ate. The reader already takes the 75 as servings, and [#45](45-pieces-and-portions-are-one-thing.md) counts the pieces the words name. Left: a link alone says "1 portion", and more than 100 pieces were cut to 100.

The recipe reader says whether what the recipe makes is pieces, and then one of them is one piece in the app.

## Outcome

Built as planned (2026-12-23). Tried on the real reader ($0.0013 of a $0.05 cap): a toffee recipe that says "Ca 75 st" gave 75 pieces, a soup for 4 gave portions. A recipe already saved or already read for a meal keeps being counted as before. Not tried on a phone.
