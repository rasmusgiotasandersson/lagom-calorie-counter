# #91 Earlier days show the bars too

Scope: project

## What this is about

Rasmus, 2027-01-01: show the bars for earlier days as well.

## What will change

Browsing Today to an earlier day shows a card with that day's intake against the target it had, as a bar with its need, and its week by what is known now (Rasmus, 2027-01-01, on the first draft: modified in the light of later days and finished weeks): a finished week as it ended, over its complete days, and a running week as today's. No card for a day that had no target.

## How it is checked

Tests with made-up figures of a finished week, a running one and a day without a target; typecheck and the tests.

## Outcome

Built so; `pastDay` works out both. Tests and typecheck pass and the translation review cost under two US cents. Not seen on a phone.
