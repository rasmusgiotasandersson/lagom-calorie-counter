# #59 Check the calibration on people who have published their data

Scope: project

## What this is

The calibration (how the app learns a person's maintenance, the calories a day at which weight holds steady) has been checked on simulated people, who follow the model's own assumptions, and on a few weeks of one person. Rasmus asked on 2026-12-27 whether there is published weight data to test it on, and on 2026-12-28 for this test and for the work to be written down.

Two sources were found on GitHub: daily weights published by 14 people, which show how long a deviation of the scale lingers (φ, the share of it left the next day), and [Lucent/health-data](https://github.com/Lucent/health-data), one person's published record of every food eaten since 2011 with weigh-ins, dense from 2020.

## What will change

- A script that runs the app's own calibration, unchanged, on Lucent's record, reading it from GitHub without storing it here.
- A document with the results of both, the searches that led nowhere, and what follows for the model.
- The app does not change. A change the results call for becomes an item of its own.

## How it will be checked

Decided before any result was seen. From a start every 30 days, 2020 to 2026, the calibration is given only the 30, 90 or 180 days before it, as if the person had just begun, and then:

1. **Forecast.** What the scale shows 7, 30 and 60 days later, given what was then eaten but no further weigh-ins. It should beat both "the weight stays where it is" and the formula's maintenance.
2. **Honesty.** The 95% range should hold about 95% of those weigh-ins.
3. **Maintenance.** The estimate against what the following 60 days show directly: average intake less the energy of the weight change.
4. **Water.** The same with the glycogen water turned off.
5. **As the app is used.** The same with each meal misjudged at random by 40%, everything logged 15% low, and three weigh-ins a week.

The months on tirzepatide (a weight-loss drug, from 2024-09-17) are shown apart: they are a harder test, not typical use.

Personal data stays out: the 13 others are given only as numbers, and nothing of Rasmus's own figures is used.

## Outcome

Done 2026-12-28. Results, method and limits are in [the calibration on published data](../scratch/calibration-on-published-data.md); the replay is `packages/core/test/sim/published.ts`.

Against the five checks: (1) the forecasts beat the formula throughout from 30 days on, but beat "the weight stays" at 60 days only on the drug, when weight moved; (2) the 95% range held 86–100% of the weigh-ins on the record as it is, about right on the whole; (3) after 90 days maintenance is within about 136 kcal, with no steady error; (4) the water component helps the fit but worsens the 60-day forecasts, which became [plan 60](60-why-the-water-component-worsens-long-forecasts.md); (5) with photo-like logging the bias is gone after 90 days, not after 30.

Different from the plan: the random meal errors are drawn five times, the direct measure's own error is allowed for in a column of its own, and two sections were added after the first results. The app is unchanged, so nothing was published to phones.
