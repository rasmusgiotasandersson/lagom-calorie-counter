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
