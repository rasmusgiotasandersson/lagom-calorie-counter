# #66 "Dagsmål" means one thing

Scope: project

## What this is

Rasmus, 2026-12-29, with two screenshots: the daily targets are given inconsistently. The same day has one target on Today and a higher one in the calorie history. The first is the plain target adjusted for what the week's earlier days left over; the second the plain target, also shown in the week's lines.

## What will change

"Dagsmål" is the adjusted target, the one aimed at that day: the history works it out for each day, as the spec already says it shows. The unadjusted one is called "grundmål" where it is shown, and Today's explanation names it with its number.

## How it is checked

A test that the history's target for today equals Today's; tests, typecheck.
