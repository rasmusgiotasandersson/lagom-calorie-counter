# A pace line on the weekly calorie bar

Scope: project

Rasmus, 2026-12-19: a vertical line on the weekly calorie bar showing where one should be at the end of today to stay apace, like the usage indicator in the Claude app.

## What will change

- `weeklyBudget` (core/budget.ts) also returns `paceKcal`: the plain targets of the past days (each day's own saved target) plus today's plain target. It is where the week's intake stands if every day up to and including today ends exactly at its plain target. It is not today's adjusted target, which moves with what was eaten, so the line does not chase the fill. Over `weekBudget` it is the line's place on the bar.
- `Bar` takes an optional `mark` (0..1) and draws a thin vertical line there. Only the week's bar gets one; today's has none.
- The bar's accessibility label says where the line is, in a new string (Swedish translated and reviewed).
- The line moves by whole days, never by time of day, as the spec says neither bar is judged by time of day.

## How it is checked

- Core tests: pace after one, three and seven days; with saved day targets that differ; on the first day of use; unaffected by what was eaten.
- Typecheck, tests, translations reviewed.

## Outcome

Done on 2026-12-19 as planned. `weeklyBudget` returns `paceKcal` (`given + target`), `Bar` takes `mark`, and the week's bar on the home screen draws a 2-pixel line in the text colour, reaching a little above and below the bar so it shows where it crosses the fill. A muted line under the bar explains it with the figure, since an unexplained marker would puzzle. Two new strings, translated and reviewed ($0.0133 in all). Not looked at on a device: how the line sits against the bar is unchecked. Commits are those of the task branch.
