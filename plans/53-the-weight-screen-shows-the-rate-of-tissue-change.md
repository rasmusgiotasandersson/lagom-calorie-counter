# #53 The weight screen shows the rate of tissue change

Scope: project

## What this is

Rasmus, 2026-12-26: what the weight screen should show is how fast the person is gaining or losing tissue, with water fluctuations and the like removed, as one slope with error bars. The method is explained for those who want it, not put in front of everyone.

## What will change

First the choice of method, on the simulation of #51 and #52: a slope with the carbohydrate water taken out, using the size the filter has learnt and its uncertainty, against the other candidates, with rows for a diet that starts with the period. Then the screen: the statement, the chart's line, a short explanation behind a tap, translations, `spec.md` and `architecture.md`, published to the preview channel.

## How it is checked

The simulation's measures against tissue truth, core and mobile tests, typecheck, reviewed translations.

## Outcome

Done on 2026-12-26. `fitTrend` takes the calibration's fit and returns the slope with the water removed and nearby days partly shared; the screen always states a rate and range, and explains it behind a tap. The "no clear change" statement is gone. 500 simulated people per row, the function the app uses:

| kind of person | typical error, kg (plain line / shown / filter) | 95 % range holds the truth (plain line / shown / filter) |
|---|---|---|
| new, 16 days | 0.60 / 0.57 / 0.54 | 86 / 94 / 90 % |
| 10 weeks in, last 16 days | 0.58 / 0.54 / 0.24 | 85 / 98 / 96 % |
| new, low-carb diet from day 1 | 1.30 / 1.06 / 0.76 | 34 / 86 / 83 % |
| 10 weeks in, a low-carb diet starts | 1.03 / 0.62 / 0.29 | 52 / 96 / 94 % |
| the same as row 2, 400 kcal a day forgotten | 0.58 / 0.54 / 0.55 | 85 / 98 / 56 % |

The two safeguards for short histories make the range a little wider than needed with history (98 %). Open: the filter's change is about twice as accurate with history and honest logging; worth revisiting with real data ([#11](11-check-the-maximum-likelihood-calibration-on-a-l.md)). Not looked at on a device. Translations reviewed ($0.015).
