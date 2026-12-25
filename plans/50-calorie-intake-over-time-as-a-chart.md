# Calorie intake over time as a chart

Scope: project

Asked by Rasmus (in chat): see the history of calorie intake as bars against the daily target as a line, and perhaps one more line for the average.

## What changes

- A screen of its own, opened from Today: one bar a day for two weeks, a month or three months, the daily target each day was steered by as a stepped line, and the period's average as a dashed line. Tapping a day shows its figures.
- The average counts only days ticked as complete, as calibration does; other days' bars are faded.

No new data: intake, completion marks and each day's saved target are already stored.

## Checked by

Unit tests of the shaping of the data.

## Outcome

A screen `history` with `HistoryChart` (plain Views, like the weight chart) over `features/history.ts`. The average is one figure for the period, over complete days; a rolling average was not built. Translation review $0.0204. The chart was not looked at on a device or simulator before publishing: none with the current Expo version was at hand.
