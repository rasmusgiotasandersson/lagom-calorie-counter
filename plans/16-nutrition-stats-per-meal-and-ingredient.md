# Nutrient breakdown per meal and ingredient, and a weekly tally against NNR

Scope: project

Rasmus, 2026-12-19: wants to see the nutrition stats, not only calories, of each logged meal and each ingredient, and to keep running tabs of how he is doing against the Nordic Nutrition Recommendations (NNR2023) over the week.

## What will change

1. The meal screen shows, for the meal and for each ingredient in it, every nutrient the app stores, grouped (energy and macros, fats, vitamins, minerals), as amounts only: no NNR comparison there. A nutrient a food has no value for shows as unknown, never as zero; a sum over only part of the items is marked as a lower bound (core already tracks this in `Resolved.incomplete`).
2. A "this week so far" tally against NNR, on the home screen, for the current week. Same measures and references as the week in review. It differs from the review in what it counts: every day with anything logged, complete or not, since for "is it enough" what is logged is a floor. A figure that falls short on a day not marked complete is shown as provisional, not as too little; one above the upper limit still counts. It shows from the first day, marked as not yet representative until three days have anything logged (the review's own minimum).
3. The core's measure calculation is shared by the review and the tally, so a reference value is changed in one place.

## How it will be checked

- Core tests for the tally: counts incomplete days, provisional status, representative flag, coverage rule unchanged, the finished-week review unchanged.
- Typecheck and the test suite; translations reviewed with `i18n:review`.
- Looked at on a phone-sized view.

## Decisions

- Meal view amounts only (Rasmus, 2026-12-19). Tally counts incomplete days and shows early figures (same day).

## Outcome

Done on 2026-12-19, as planned, with these choices. `measuresOver` in `core/week-review.ts` is the review's measure calculation lifted out so the review and the new `weekToDate` share it; the review's behaviour is unchanged (its tests pass untouched). `weekToDate` averages over days with anything logged and marks `provisional` an amount below its recommended level when some logged day is not complete; shares of energy and an excess over the upper limit are never provisional, because missing food cannot lower them. `representative` is three days with anything logged. `nutrient-rows.ts` holds the list of rows a meal or item shows, so the screens do not decide it; a value no food gave is unknown, and a sum over some inputs is a lower bound shown with ≥. The meal editor shows a collapsed "Nutrients" toggle on each item and one for the whole meal; today's screen has a "This week so far" card, its list collapsed, using the review's list component (`MeasureList`, extracted from the review screen). The names reuse the review's existing strings; only energy and cholesterol are new, plus 11 more strings, translated and reviewed ($0.0226). Not looked at on a device: layout is unchecked. Commits: `ea7243c`, `b0fee56`, `c93f8c8`, `3c2e8c9`.
