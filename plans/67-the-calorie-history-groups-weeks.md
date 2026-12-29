# #67 The calorie history groups the days into weeks

Scope: project

## What this is

Rasmus, 2026-12-29: group the weeks, and show each week's average intake against the week's average calorie target (the unadjusted one), keeping each day's adjusted target. To try.

## What will change

The chart shows whole weeks with a gap between them, and two lines across each week: the average intake of its complete days and the average plain target of those days. They replace the period's average line; its figure stays in the text.

## How it is checked

Tests, typecheck, and the chart's geometry drawn in a browser from made-up figures.

## Outcome

Built on 2026-12-29. The weekly lines are both amber (average solid, target dashed): in a cream dash the target could not be told from the days' targets. Checked by drawing the chart's geometry in a browser with made-up figures, not on a phone. Where a week's average and target coincide, the dashes lie on the solid line.
