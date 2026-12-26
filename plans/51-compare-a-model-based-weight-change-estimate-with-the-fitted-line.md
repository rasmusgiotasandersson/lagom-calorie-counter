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

## Outcome

Done on 2026-12-26. `calibrate` takes an optional `changeSince` and returns `change` (tissue weight, kg, with a standard error); the app does not use it, so nothing was published. `pnpm --filter @scc/core exec tsx test/sim/change.ts` runs the comparison. 500 simulated people per row, weighing daily, each with their own deficit (−700 to +400 kcal a day), scatter, lingering deviation and water, and a formula estimate off by its usual error. The line's probability is its Bayesian reading with a flat prior (Student's t).

| kind of person | typical error of the change, kg (line / model) | 95 % range holds the truth (line / model) | "≥80 % sure" is right (line / model) |
|---|---|---|---|
| new, 16 days | 0.60 / 0.54 | 86 % / 90 % | 91 % / 92 % |
| new, 42 days | 0.41 / 0.50 | 82 % / 92 % | 98 % / 98 % |
| 10 weeks in, last 16 days | 0.58 / 0.24 | 85 % / 96 % | 92 % / 99 % |
| the same, 400 kcal a day forgotten in them | 0.58 / 0.55 | 85 % / 56 % | 92 % / 87 % |
| the same, 3 feast days, logged | 0.65 / 0.29 | 87 % / 96 % | 93 % / 98 % |
| the same, 3 feast days, not logged | 0.58 / 0.35 | 87 % / 88 % | 93 % / 94 % |

The model is far better once there are weeks of history before the period and the log stays as good as it was. With no history it is about even, and worse at 42 days, where it is still pulled toward the formula. When logging worsens during the period its range is much too narrow. The line's range is too narrow everywhere, since it treats days as independent.

Limits: the simulated world is largely the filter's own model, which favours it. Not run on real data.

Open, Rasmus's call: whether the weight screen's statement comes from the model. The agent's proposal: yes, as a sentence with a range and in words rather than a line, saying that it rests on the food log as well as the scale.
