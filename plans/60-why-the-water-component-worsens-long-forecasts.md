# #60 Why the water component worsens long forecasts

Scope: project

## What this is

Found in [plan 59](59-check-the-calibration-on-people-who-published-their-data.md): on one person's published record the weigh-ins clearly support the glycogen water component, yet forecasts 60 days ahead are better without it (squared error 0.4 kg² lower, ± 0.15, with 90 or 180 days of data). Maintenance is equally good either way, so nobody's target is wrong because of it. Figures: [the calibration on published data](../scratch/calibration-on-published-data.md).

## What could explain it

None of these is tested:

- "Usual" carbohydrate is the average of the days seen, so after a lasting change of diet the signal stays away from zero.
- Carbohydrate above the usual is taken to bind water without limit, while the body's stores fill up.
- Chance: one person, and about 35 forecasts that share data.

## How it would be checked

The replay in `packages/core/test/sim/published.ts` with a changed signal, and the simulated people. Rasmus's longer export ([plan 11](11-check-the-maximum-likelihood-calibration-on-a-l.md)) is a second person to test on.
