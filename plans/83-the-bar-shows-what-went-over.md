# #83 The bar shows what went over

Scope: project

## What this is about

Reported: over the day's target, Today's bar is only full, so how far over it went cannot be seen in it. It amends what [#75](75-colour-calories-over-target-and-over-need.md) settled (no colour, no mark on the day's bar). Rasmus, 2027-01-01: try a line at the target and the part past it in the brand's marker yellow.

## What will change

Over its limit, the bar's whole width is what was eaten: petrol up to the limit, marker yellow past it. On the day's bar a thin line in ink stands at the target. On the week's bar the part past the budget is yellow and the pace line keeps its place on the new scale. At or under the limit nothing changes.

## How it is checked

A test of the bar's proportions with made-up figures, typecheck, the tests, and a look at the rendered card.

## Outcome

Built as planned: `barParts` gives the proportions, `Bar` draws the part past the limit in the palette's new `marker` colour, the same yellow in light and dark, as drawn. Tests and typecheck pass. The proportions were drawn as a mock picture; the component itself was not seen on a screen.
