# Learn from corrections that are far off

Scope: project

Rasmus, 2026-12-20: he and his wife have both been suggested 100 g of Bregott from photos of sandwiches, a normal slice holds 10 g, and they have corrected it each time. The learning of amounts ([amounts.ts](../packages/core/src/amounts.ts)) drops every correction whose ratio (logged over the model's own grams) is outside 0.25 to 4, as a typo or another thing altogether. A 100 g suggestion corrected to 10 to 20 g has a ratio of 0.1 to 0.2 and is therefore never learned, however often it is repeated.

## What will change

- A ratio outside the band is clamped to it instead of dropped, so a far-off correction still moves the estimate in the right direction (a tenth is learned as a quarter), and the lower bound is widened to 0.1.
- A test: five corrections of 100 g to 10 g give a factor well below 1, where they gave none.

## Unknown

The origin of the 100 g itself (which path gave it) is not found: the correction history of those meals is the evidence needed. This item only makes the app stop repeating a misjudgement that has been corrected.

## Outcome

`learnedFactor` now clamps each ratio to 0.1 to 4 instead of dropping those outside 0.25 to 4. Five corrections of 100 g to 10 g now give a factor near 0.1 (halfway to it after one). The test that treated a ratio of ten as a typo was changed to match, since a suggestion ten times too small is clamped to four and no longer ignored. Not found: why the model or the pipeline suggested 100 g in the first place; the corrected meals' history would show it.
