# #52 Compare a slope fitted with the model's noise levels

Scope: project

## What this is

Rasmus, 2026-12-26: whatever method the weight screen uses, what it shows is the best estimate of a single slope over the chosen period, with error bars or the like. [#51](51-compare-a-model-based-weight-change-estimate-with-the-fitted-line.md) compared the fitted line with the filter's change. This adds a third candidate to the same simulation: one slope over the period's weigh-ins only, fitted with the scatter and lingering deviation the filter has learnt, so that days close together count as less than independent.

## How it is checked

The same rows and measures as #51. No app change.
