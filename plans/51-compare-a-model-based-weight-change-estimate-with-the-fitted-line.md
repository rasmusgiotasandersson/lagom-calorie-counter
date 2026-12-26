# #51 Compare a model-based weight change with the fitted line

Scope: project

## What this is

The weight screen says whether weight has moved over a chosen period by fitting a straight line to the weigh-ins and requiring the slope to be two standard errors from zero ([plan 19](19-weight-trend-regression.md)). Rasmus, 2026-12-26, asked whether something Bayesian fits better, such as the calibration's own model with its error estimates. The calibration filter is already Bayesian; asked for the change in weight over a period, it can give a probability and a range.

## What will change

Only the comparison. The filter gains an optional "change since a day" result, and a script under `packages/core/test/sim/` runs both methods on simulated people whose true change is known. The app does not change; that is a later decision.

## How it is checked

For each method and kind of person: when it says a direction with 80 % or more, how often that is right; how often it says one at all; how often its 95 % range holds the true change; and the typical error of the change. The kinds include people who eat more than they log, where the model could do worse than the line.

## What needs deciding

Afterwards, Rasmus: whether the weight screen's statement comes from the model, stays with the line, or changes some other way.
