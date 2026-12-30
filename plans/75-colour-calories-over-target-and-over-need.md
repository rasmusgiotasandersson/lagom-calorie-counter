# #75 Colour calories over the target and over the energy need

Scope: project

## What this is about

Rasmus, 2026-12-30: today's calories should show what goes over the target in orange or yellow and what goes over the energy need in red, or something along those lines, possibly rethought for gaining and maintaining. Everything should be related both to the goal and to the status quo.

Two lines are compared with: the **target** (the day's adjusted target, what serves the goal) and the **need** (the calibrated maintenance, what keeps weight as it is).

## What it departs from

The brand record says that over budget is shown in ink and words, never red, red being kept for errors, and that the app must never make anyone feel graded ([brand.md](../brand/brand.md)). The bar's own rule is that nothing about eating is an alarm. Colouring the overshoot gives up part of that: a day over reads at a glance, and reads more like a verdict. Building this means changing those rules.

## Decided

Rasmus, 2026-12-30: go by the design documents, not the colour suggestion, and show the numbers clearly. No colour, no tick on the bar.

## How it was checked

Typecheck, tests and lint, with a test of the need average. Not yet seen on a screen.

## Outcome

The Today card states, in ink and larger than before, what is left of or over the target, and under it how far under or over the energy need the day stands. The week card adds the average of the week's earlier logged days against the need of the same days (`averageNeedSoFar` in core/budget.ts), and nothing during the baseline or before a day is logged. The same words serve every goal, since they say where the day stands and leave the judging to the reader. The calorie history already showed the need and is unchanged, as are past days browsed on Today.
