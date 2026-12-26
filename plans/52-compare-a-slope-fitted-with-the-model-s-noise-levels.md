# #52 Compare a slope fitted with the model's noise levels

Scope: project

## What this is

Rasmus, 2026-12-26: whatever method the weight screen uses, what it shows is the best estimate of a single slope over the chosen period, with error bars or the like. [#51](51-compare-a-model-based-weight-change-estimate-with-the-fitted-line.md) compared the fitted line with the filter's change. This adds a third candidate to the same simulation: one slope over the period's weigh-ins only, fitted with the scatter and lingering deviation the filter has learnt, so that days close together count as less than independent.

## How it is checked

The same rows and measures as #51. No app change.

## Outcome

Done on 2026-12-26. `test/sim/change.ts` has a third method, `slope`: a generalized least squares fit (a straight line where nearby days' deviations count as partly shared) over the period's weigh-ins, with the morning scatter and lingering deviation from the filter's fit taken as known. 500 simulated people per row; the rows are #51's.

| kind of person | typical error, kg (line / slope / model) | 95 % range holds the truth (line / slope / model) |
|---|---|---|
| new, 16 days | 0.60 / 0.57 / 0.54 | 86 / 92 / 90 % |
| new, 42 days | 0.41 / 0.41 / 0.50 | 82 / 92 / 92 % |
| 10 weeks in, last 16 days | 0.58 / 0.57 / 0.24 | 85 / 92 / 96 % |
| the same, 400 kcal a day forgotten | 0.58 / 0.57 / 0.55 | 85 / 94 / 56 % |
| the same, feast days logged | 0.65 / 0.69 / 0.29 | 87 / 89 / 96 % |
| the same, feast days not logged | 0.58 / 0.59 / 0.35 | 87 / 94 / 88 % |

The slope is about as accurate as the line, with a range that is close to honest and does not depend on the food log. It names a direction less often, because the line was overconfident. The model remains far more accurate with history and honest logging.

Open, Rasmus's call: which of the three the weight screen uses. The agent's proposal: the slope.
