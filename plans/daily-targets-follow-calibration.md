# Daily targets that follow calibration

## What it is about

The week's plain daily target was frozen at the week's first open, which on a week start happens before the morning weigh-in. The target of the week of 2026-12-11 was saved 34 seconds before Rasmus's weigh-in, from a maintenance of 2,677.5 kcal when the best estimate was 2,787, so Monday's target came out 192 kcal below what the same method gives with the current estimate.

## What will change (Rasmus chose this on 2026-12-14)

- Each day gets its own plain target, set from the calibrated maintenance with that day's weigh-in counted, and saved once the day has a weigh-in or its first meal, whichever comes first. The goal rate still changes only at a week start.
- Today's target is today's plain target plus the past days' surplus or shortfall against their own saved targets, spread over today and the days left (kept within the floor and the 30% rise).
- What a past day was measured against stays as it was saved, so one weigh-in cannot move earlier days or swing the last day of the week.
- Stored per day instead of per week; existing week rows are carried over as the targets of their days.
- spec.md (Weekly budget), architecture.md, DECISIONS.md and the interface text are updated with it. Wording for users, from Rasmus: each day's target is worked out adaptively to reach the chosen weight change per week, without large swings between days.

## How it is checked

Tests in core for the budget and the plan (including this week's numbers), the data layer's migration, and the mobile plan assembly. The change stays JavaScript-only so it can go out as an over-the-air update.

## To decide

Nothing blocking; defaults are named in the commit that does the work.
