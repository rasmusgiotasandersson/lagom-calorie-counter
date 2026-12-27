# The calibration on people who have published their data

Checked 2026-12-27 and 28 by Claude for Rasmus ([plan 59](../plans/59-check-the-calibration-on-people-who-published-their-data.md)). The calibration is how the app learns maintenance, the calories a day at which weight holds steady; the model is described in [architecture.md](../architecture.md) and `packages/core/src/calibration.ts`. Until now it had mostly met simulated people, who follow its own assumptions.

## Conclusions

1. **Maintenance is learnt, and the stated uncertainty is about right.** On one person with every meal weighed for years, 90 days of data give maintenance to within about 136 kcal of what the next 60 days show, some 98 of which is the comparison's own error. The formula alone is 298 off, nearly all of it a steady overestimate.
2. **A consistent estimator is enough, but it takes time.** With meals misjudged by 40% at random, everything logged 15% low and three weigh-ins a week, the bias is gone after 90 days (12 kcal) but not after 30 (204 kcal, toward the formula).
3. **Scales linger in nearly everyone, and by different amounts.** The lingering deviation belongs in the model, and its persistence φ (the share left the next day) should be fitted to each person: typically about 0.65, with 80% of people between about 0.45 and 0.8.
4. **The model is no good for foretelling weight far ahead when weight is stable.** Before this person's weight-loss drug, "the weight stays where it is" beat it at 60 days (1.13 against 1.35 kg). An error of 100 kcal a day is 0.8 kg in 60 days. On the drug, when weight moved, the model won (1.22 against 1.71 kg). The app should not show such forecasts as if they were precise.
5. **The water component is right about the scale and doubtful further out.** The weigh-ins support it clearly (log-likelihood, a score of how probable the data is, up by 6 to 28), and the size learnt, 1.2 to 1.8 kg, agrees with the starting value of 1.5. But forecasts 60 days ahead were better without it, by more than two standard errors with 90 and 180 days of data. Maintenance is equally good either way. The reason is not known: [plan 60](../plans/60-why-the-water-component-worsens-long-forecasts.md).

Nothing here calls for a change in the app now.

Limits: conclusions 1, 2, 4 and 5 rest on one man, who weighs his food, has lost and regained a lot of weight, and is not typical. The meal errors in 2 are added by us. Starts 30 days apart share data, so the forecasts are fewer in effect than their number.

## How long a deviation of the scale lingers

**Data.** Daily weights published on GitHub by 14 people, about 9,400 weigh-in days (97 to 1,705 each), found by searching for common file names and app exports. Left out: files with repeated or filled-in values, few days in a row, mixed times of day, and data that was not one adult's. The 13 besides Lucent are numbered, not named, and their files are not kept here: some may not have thought of their file as public health data. The figures can therefore be redone from the method, not from a stored list.

**Method.** The app's weight model without food: weight follows a trend whose slope drifts (fitted) and which moves a little at random each day (0.07 kg, about 550 kcal), plus a lingering deviation E with persistence φ, plus scatter. First weigh-in of the day, morning preferred; values more than five typical day-to-day changes from their neighbours dropped (at most five per person). φ was tried at 12 levels from 0 to 0.95 with the rest fitted by maximum likelihood; the range is where 2 × log-likelihood is within 3.84 of its best. On simulated weights with each person's own pattern of days, the median estimate came back at 0.20–0.45 for a true 0.3 and 0.75–0.85 for a true 0.8.

| person | weigh-in days | φ | 95% range |
|---|---|---|---|
| 1 | 1,705 | 0.70 | 0.60–0.70 |
| 2 ([Lucent](https://github.com/Lucent/health-data)) | 1,548 | 0.95 | 0.70–0.95 |
| 3 | 1,540 | 0.85 | 0.80–0.90 |
| 4 | 823 | 0.70 | 0.60–0.80 |
| 5 | 711 | 0.70 | 0.50–0.80 |
| 6 | 651 | 0.40 | 0.40–0.50 |
| 7 | 624 | 0.30 | 0.20–0.60 |
| 8 | 588 | 0.50 | 0.40–0.70 |
| 9 | 396 | 0.95 | 0.80–0.95 |
| 10 | 232 | 0.50 | 0.40–0.60 |
| 11 | 230 | 0.40 | 0.30–0.60 |
| 12 | 186 | not identifiable | 0–0.95 |
| 13 | 114 | 0.85 | 0.30–0.95 |
| 14 | 97 | 0.40 | 0.20–0.80 |

A beta distribution fitted over all 14 has median 0.64 and its middle 80% at 0.45–0.81. The median moves from 0.71 to 0.54 as the assumed daily movement of true weight goes from 0 to 0.12 kg, and by 0.03 at most when any one person is left out. E's spread is 0.35–0.87 kg, median 0.52. In 13 of 14 the data clearly wants it (2 × log-likelihood up by 9 to 328). Without food logs E also holds glycogen water, so it is larger than the app's.

**Against the literature.** The one study found, 12 people with about 40 weigh-ins each ([Khosla and Billewicz 1964](https://doi.org/10.1079/BJN19640022)), has correlations of 0.37, 0.14 and 0.03 at one, two and three days, which points to φ near 0.4. Short series with the trend removed push such figures down.

## What simulation says about leaving parts out

Simulated people weighed daily, on the full model.

- **φ takes long to learn.** For a true 0.88, the middle 80% of estimates is 0.00–0.95 after 30 days, 0.44–0.95 after 180 and 0.72–0.95 after two years.
- **It hardly matters for maintenance.** The error is about the same (130–170 kcal at 30 days, 93–110 at 90 to 180) whether φ is fitted, fixed at 0.8, or E is left out. Leaving E out makes the range too narrow (it holds 88% instead of 92% at 30 days when φ is 0.88), and fixing all noise levels does so for people whose scales are noisy (84%). Missing 40% of weigh-ins hardly matters.

So nothing is gained by fixing φ, and the people above show that no one value would suit them.

## Lucent: the app's calibration on a complete food log

**Data.** [Lucent/health-data](https://github.com/Lucent/health-data): every food eaten since 2011, weighed, and fasted weigh-ins, dense from 2020. The owner publishes it for others to analyse. It has no licence, so it is read from GitHub at a pinned version and not stored here.

**Method.** `pnpm --filter @scc/core calibration:published` (half a minute; `packages/core/test/sim/published.ts`) runs `calibrate` unchanged from a start every 30 days, February 2020 to December 2025, on the 30, 90 or 180 days before. Then:

- *Forecast*: a weigh-in 7, 30 or 60 days on (or up to three days later), given what was eaten meanwhile and no more weigh-ins. "Weight stays" and "formula" are the same forecast from no change and from the formula's maintenance.
- *Maintenance*: against average intake over the next 60 days less the energy of the weight change.

The checks were set before the results were seen. Three things were added after: five draws of the random errors instead of one, the column that allows for the direct measure's own error, and the last two sections. Whether maintenance rises when more is eaten was asked because it could explain the poor long forecasts; there is no sign of it.

### Before the drug

| scenario | window, days | ahead, days | forecasts | error, kg | mean error, kg | within 95% range | weight stays, kg | formula, kg |
|---|---|---|---|---|---|---|---|---|
| as recorded | 30 | 7 | 39 | 0.63 | 0.18 | 95% | 0.79 | 0.80 |
| as recorded | 30 | 30 | 34 | 0.71 | 0.01 | 100% | 0.77 | 1.08 |
| as recorded | 30 | 60 | 35 | 1.39 | 0.12 | 97% | 1.15 | 2.26 |
| as recorded | 90 | 7 | 40 | 0.69 | 0.10 | 88% | 0.82 | 0.80 |
| as recorded | 90 | 30 | 34 | 0.79 | -0.21 | 100% | 0.84 | 1.08 |
| as recorded | 90 | 60 | 35 | 1.35 | -0.10 | 94% | 1.13 | 2.25 |
| as recorded | 180 | 7 | 40 | 0.65 | 0.08 | 90% | 0.81 | 0.78 |
| as recorded | 180 | 30 | 34 | 0.77 | -0.26 | 97% | 0.84 | 1.08 |
| as recorded | 180 | 60 | 35 | 1.30 | -0.17 | 94% | 1.13 | 2.25 |
| as recorded, no water component | 30 | 7 | 39 | 0.72 | 0.27 | 87% | 0.85 | 0.84 |
| as recorded, no water component | 30 | 30 | 34 | 0.72 | 0.12 | 97% | 0.81 | 1.12 |
| as recorded, no water component | 30 | 60 | 35 | 1.39 | 0.25 | 97% | 1.16 | 2.32 |
| as recorded, no water component | 90 | 7 | 40 | 0.69 | 0.15 | 88% | 0.85 | 0.82 |
| as recorded, no water component | 90 | 30 | 34 | 0.73 | -0.18 | 100% | 0.87 | 1.11 |
| as recorded, no water component | 90 | 60 | 35 | 1.19 | -0.07 | 89% | 1.16 | 2.30 |
| as recorded, no water component | 180 | 7 | 40 | 0.67 | 0.15 | 90% | 0.84 | 0.80 |
| as recorded, no water component | 180 | 30 | 34 | 0.68 | -0.22 | 100% | 0.87 | 1.11 |
| as recorded, no water component | 180 | 60 | 35 | 1.10 | -0.13 | 97% | 1.14 | 2.30 |
| photo-like errors, 15% low, three weigh-ins a week | 30 | 7 | 140 | 0.84 | 0.47 | 91% | 0.97 | 1.25 |
| photo-like errors, 15% low, three weigh-ins a week | 30 | 30 | 115 | 1.49 | 0.88 | 95% | 0.94 | 2.57 |
| photo-like errors, 15% low, three weigh-ins a week | 30 | 60 | 115 | 2.36 | 1.41 | 97% | 1.32 | 5.04 |
| photo-like errors, 15% low, three weigh-ins a week | 90 | 7 | 165 | 0.76 | 0.09 | 89% | 0.89 | 1.07 |
| photo-like errors, 15% low, three weigh-ins a week | 90 | 30 | 135 | 0.90 | -0.16 | 96% | 0.94 | 2.40 |
| photo-like errors, 15% low, three weigh-ins a week | 90 | 60 | 135 | 1.54 | 0.04 | 93% | 1.25 | 4.92 |
| photo-like errors, 15% low, three weigh-ins a week | 180 | 7 | 165 | 0.75 | 0.06 | 93% | 0.90 | 1.06 |
| photo-like errors, 15% low, three weigh-ins a week | 180 | 30 | 135 | 0.90 | -0.26 | 96% | 0.97 | 2.38 |
| photo-like errors, 15% low, three weigh-ins a week | 180 | 60 | 135 | 1.43 | -0.12 | 95% | 1.21 | 4.88 |

| scenario | window, days | starts | maintenance error, kcal | mean error | stated standard error | within 95% range | the same, with the measure's own error | formula error, kcal | formula mean error |
|---|---|---|---|---|---|---|---|---|---|
| as recorded | 30 | 38 | 205 | 46 | 164 | 92% | 97% | 297 | 277 |
| as recorded | 90 | 38 | 136 | 3 | 93 | 84% | 97% | 298 | 278 |
| as recorded | 180 | 38 | 130 | -1 | 92 | 84% | 95% | 298 | 278 |
| as recorded, no water component | 30 | 38 | 196 | 58 | 169 | 97% | 100% | 297 | 277 |
| as recorded, no water component | 90 | 38 | 130 | 6 | 95 | 89% | 97% | 298 | 278 |
| as recorded, no water component | 180 | 38 | 124 | -0 | 91 | 82% | 95% | 298 | 278 |
| photo-like errors, 15% low, three weigh-ins a week | 30 | 140 | 343 | 204 | 218 | 87% | 90% | 622 | 610 |
| photo-like errors, 15% low, three weigh-ins a week | 90 | 155 | 172 | 12 | 110 | 76% | 94% | 634 | 623 |
| photo-like errors, 15% low, three weigh-ins a week | 180 | 155 | 155 | -1 | 105 | 79% | 98% | 635 | 624 |

### On the weight-loss drug

| scenario | window, days | ahead, days | forecasts | error, kg | mean error, kg | within 95% range | weight stays, kg | formula, kg |
|---|---|---|---|---|---|---|---|---|
| as recorded | 30 | 7 | 13 | 0.56 | 0.18 | 100% | 0.54 | 0.65 |
| as recorded | 30 | 30 | 14 | 0.86 | 0.22 | 93% | 1.08 | 1.35 |
| as recorded | 30 | 60 | 14 | 1.62 | 0.43 | 93% | 1.63 | 2.68 |
| as recorded | 90 | 7 | 13 | 0.52 | 0.13 | 92% | 0.55 | 0.65 |
| as recorded | 90 | 30 | 14 | 0.72 | 0.08 | 86% | 1.14 | 1.36 |
| as recorded | 90 | 60 | 14 | 1.22 | 0.23 | 93% | 1.71 | 2.67 |
| as recorded | 180 | 7 | 13 | 0.53 | 0.12 | 100% | 0.57 | 0.65 |
| as recorded | 180 | 30 | 14 | 0.71 | 0.03 | 86% | 1.18 | 1.34 |
| as recorded | 180 | 60 | 14 | 1.21 | 0.21 | 86% | 1.72 | 2.66 |
| as recorded, no water component | 30 | 7 | 13 | 0.56 | 0.22 | 100% | 0.53 | 0.65 |
| as recorded, no water component | 30 | 30 | 14 | 0.70 | 0.22 | 93% | 1.06 | 1.36 |
| as recorded, no water component | 30 | 60 | 14 | 1.42 | 0.45 | 100% | 1.60 | 2.70 |
| as recorded, no water component | 90 | 7 | 13 | 0.51 | 0.13 | 92% | 0.54 | 0.63 |
| as recorded, no water component | 90 | 30 | 14 | 0.68 | 0.00 | 93% | 1.16 | 1.33 |
| as recorded, no water component | 90 | 60 | 14 | 1.12 | 0.19 | 86% | 1.67 | 2.67 |
| as recorded, no water component | 180 | 7 | 13 | 0.51 | 0.13 | 100% | 0.54 | 0.63 |
| as recorded, no water component | 180 | 30 | 14 | 0.68 | 0.01 | 93% | 1.16 | 1.33 |
| as recorded, no water component | 180 | 60 | 14 | 1.13 | 0.20 | 93% | 1.67 | 2.67 |
| photo-like errors, 15% low, three weigh-ins a week | 30 | 7 | 60 | 0.66 | 0.25 | 87% | 0.66 | 1.05 |
| photo-like errors, 15% low, three weigh-ins a week | 30 | 30 | 65 | 1.19 | 0.47 | 89% | 0.96 | 2.67 |
| photo-like errors, 15% low, three weigh-ins a week | 30 | 60 | 65 | 1.79 | 0.78 | 91% | 1.41 | 5.20 |
| photo-like errors, 15% low, three weigh-ins a week | 90 | 7 | 60 | 0.54 | 0.10 | 88% | 0.58 | 0.92 |
| photo-like errors, 15% low, three weigh-ins a week | 90 | 30 | 65 | 0.78 | 0.03 | 89% | 0.98 | 2.52 |
| photo-like errors, 15% low, three weigh-ins a week | 90 | 60 | 65 | 1.33 | 0.18 | 88% | 1.50 | 5.09 |
| photo-like errors, 15% low, three weigh-ins a week | 180 | 7 | 60 | 0.53 | 0.12 | 90% | 0.56 | 0.90 |
| photo-like errors, 15% low, three weigh-ins a week | 180 | 30 | 65 | 0.75 | 0.03 | 89% | 0.99 | 2.53 |
| photo-like errors, 15% low, three weigh-ins a week | 180 | 60 | 65 | 1.24 | 0.18 | 89% | 1.48 | 5.09 |

| scenario | window, days | starts | maintenance error, kcal | mean error | stated standard error | within 95% range | the same, with the measure's own error | formula error, kcal | formula mean error |
|---|---|---|---|---|---|---|---|---|---|
| as recorded | 30 | 15 | 176 | 59 | 132 | 93% | 100% | 344 | 329 |
| as recorded | 90 | 15 | 140 | 39 | 80 | 80% | 93% | 344 | 329 |
| as recorded | 180 | 15 | 142 | 35 | 79 | 80% | 93% | 344 | 330 |
| as recorded, no water component | 30 | 15 | 172 | 64 | 132 | 87% | 100% | 343 | 328 |
| as recorded, no water component | 90 | 15 | 138 | 35 | 80 | 80% | 93% | 344 | 329 |
| as recorded, no water component | 180 | 15 | 140 | 36 | 80 | 80% | 93% | 344 | 329 |
| photo-like errors, 15% low, three weigh-ins a week | 30 | 70 | 192 | 93 | 159 | 91% | 93% | 641 | 631 |
| photo-like errors, 15% low, three weigh-ins a week | 90 | 70 | 163 | 21 | 93 | 70% | 91% | 642 | 633 |
| photo-like errors, 15% low, three weigh-ins a week | 180 | 70 | 157 | 20 | 92 | 76% | 94% | 642 | 633 |

### Does the water component help?

Whole stretches, fitted at once: log-likelihood with and without it, and what is learnt.

| stretch | weigh-ins | gain in log-likelihood | water learnt, kg | lingering kg | φ | morning scatter, kg |
|---|---|---|---|---|---|---|
| 2020-02-01 to 2021-12-31 | 223 | 5.6 | 1.40 ± 0.33 | 0.41 | 0.87 | 0.31 |
| 2022-01-01 to 2024-09-16 | 685 | 27.5 | 1.81 ± 0.22 | 0.56 | 0.90 | 0.31 |
| 2024-09-17 to 2026-02-28 | 372 | 13.1 | 1.23 ± 0.21 | 0.35 | 0.49 | 0.03 |

Forecasts from the same starts, squared error without it less with it (positive: it helps), kg², ± one standard error:

| window, days | 7 ahead | 30 ahead | 60 ahead |
|---|---|---|---|
| 30 | 0.09 ± 0.04 | -0.06 ± 0.06 | -0.19 ± 0.16 |
| 90 | -0.00 ± 0.03 | -0.08 ± 0.05 | -0.36 ± 0.15 |
| 180 | 0.02 ± 0.03 | -0.11 ± 0.04 | -0.40 ± 0.14 |

### Does maintenance follow intake?

Rise in directly measured maintenance over the estimate, per kcal more eaten a day than in the window before, ± one standard error:

- 30 days: -0.20 ± 0.15
- 90 days: -0.06 ± 0.13
- 180 days: 0.01 ± 0.13

## Data that was looked at and not used

- **Weigh2Go** ([Cornell](https://doi.org/10.6077/f5pk-hs90)): 129 employees with a smart scale for two years, 75,910 weighing days. The open files hold only start and end weights and the number of days, and the [registration](https://clinicaltrials.gov/study/NCT03717428) says individual data is not shared.
- **NoHoW** ([Turicchi 2020](https://doi.org/10.1371/journal.pone.0232152)): 1,421 people, about 2.5 weigh-ins a week for a year and a half, on request. The best source if a real population figure is ever needed. Rasmus preferred not to ask researchers for data (2026-12-28).
- Single people or no usable daily weights: [Zenodo 10777370](https://zenodo.org/records/10777370) and several Kaggle sets, some of them made up. [PMData](https://datasets.simula.no/pmdata/) could not be read.
