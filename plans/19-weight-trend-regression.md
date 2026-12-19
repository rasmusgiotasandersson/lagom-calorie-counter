# The weight trend as a fitted line over a chosen interval

Scope: project

Rasmus, 2026-12-19: the Kalman filter trend (a running estimate that weighs each new observation by how certain it is) is very hard for users to understand and not particularly helpful; he values it for debugging, but can export the data and have an agent analyze it. Users are better served by a straight line fitted to the weigh-ins (linear regression) and a plain statement of the pace per week and per month, as a decrease, an increase or none, and the cumulative change. That needs an interval to base it on: by default from the start of the current goal, or from calibration start, until today, with a date picker for both ends.

## What will change

- **Core** (`weight-trend.ts`, pure): `fitTrend(weights, from, to)` fits kg against day by ordinary least squares over the weigh-ins in the interval and returns the pace per day (and so per week, and per month as a twelfth of 365.25 days), the change over the interval along the line, the line's two end values, the weigh-in count, and the slope's standard error. It says `clear` when the pace is at least two standard errors from zero, which is what "no clear change" means; with fewer than three weigh-ins, or on fewer than seven different days, there is no fit and the screen says there are too few weigh-ins. `trendStart(...)` gives the default start: the first day of the earliest week in the unbroken run of weeks, up to the current one, whose saved week target has the same goal rate as this week's, when there is a goal; otherwise the first logged day (what calibration starts from); at most today.
- **The weight screen**: the chart shows the interval instead of the last 90 days, with the fitted straight line in place of the filter's line (the legend says "Trend line"), and above it the statement ("Losing about 0.5 kg a week, 2 kg a month. −3 kg since 1 Oct", "Gaining …", or "No clear change in weight since 3 Nov", each with a muted "probably between … and … kg a week" from two standard errors, when it is not none). Two date buttons, From and To, each opening a calendar to pick the day (the end no later than today, the start before the end), and a reset to the default. Calendar in plain JavaScript, since the phone's own date picker is native code and would need a new build, not an update.
- The filter stays where it is used for something else: calibration, the weekly review's change in trend weight, and the export's trend column. The week review's line is not changed here (a week of weigh-ins gives a fit too uncertain for that figure; raised with Rasmus in the report).
- Strings translated and reviewed; `spec.md` and `architecture.md` updated.

## How it is checked

- Core tests: exact fits on made-up data (a steady loss, a gain, flat with scatter), the clear/none decision, too few weigh-ins or days, a start day of the current goal across a changed goal and across a gap, a weigh-in at both ends of the interval.
- Mobile tests: chart geometry for an interval and a line, the default interval from saved week targets, the calendar's month grid (Monday first, month lengths, leap year).
- Typecheck, all tests, translations reviewed.
