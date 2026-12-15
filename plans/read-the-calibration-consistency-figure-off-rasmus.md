# Read the calibration `consistency` figure off Rasmus's own data

## What it is about

Calibration works out a person's maintenance (the calories a day at which their weight holds steady) with a Kalman filter: a running estimate that weighs each weigh-in and each logged day by how noisy it is assumed to be. Those noise settings (weigh-in scatter, intake error, water shifts and others, listed in [architecture.md](../architecture.md#where-the-calibration-settings-come-from)) are guesses. So far they have only been tried on simulated people built on the same guesses.

`consistency` is the filter's own check on them. For each weigh-in it measures how far off the filter's prediction was, in units of the spread the filter expected, squares that and averages it (`meanSquaredSurprise`). About 1 means the settings fit; well above 1 means the filter is too sure of itself, well below 1 means it is too cautious. This item runs the filter on Rasmus's real history and reads that figure, which is the first check against a real person.

## What will change

1. **A script that reads the app's export.** `packages/core/test/sim/real.ts`, run as `pnpm --filter @scc/core calibration:real <path-to-csv> [--prior <kcal>]`. It reads the CSV from Settings → Export (columns `day`, `kcal`, `complete`, `weight_kg`, `weight_morning`) by header name, builds the filter's input and prints:
   - `consistency` with the settings exactly as set (scatter adaptation turned off), and the number of weigh-ins behind it;
   - the scatter scale the app applies to this person today (`scatterScale`), i.e. what weigh-in scatter their data implies, in kg;
   - the same with each setting at half and at double, one at a time, to see which setting moves the figure toward 1. This is the sweep's method, applied to real data;
   - the scatter of weigh-ins around a straight line fitted to each week, a simple estimate that uses no model. It shows whether a misfit lies in the scale or in the rest of the model.

   It uses only the public `calibrate` function, so it does not touch `calibration.ts`, which the item in Now changes. The formula estimate is not in the export. `--prior` takes it from the app's profile screen, and without it the script falls back to the average of complete days and says so. The prior barely moves `consistency`, which comes from the weigh-ins.
2. **Results in the documents.** Only aggregate figures go into the repo: the number of days and weigh-ins, `consistency`, the scale and the half/double results. No weights, no daily rows. The figures go into architecture.md's settings section: the "Basis" column for `scatterKg` and the others the data speaks to, plus a sentence after the table that replaces "the filter's behaviour on real data is unchecked". If a setting clearly misfits, I add an item to PLAN.md to change it. The setting is not changed in this item. The export file stays outside the repo.
3. **PLAN.md**: the item is removed when done, and this plan file is deleted in the same commit.

## How it is checked

- A test feeds the script's parser a CSV written from a simulated person whose noise matches the settings, and checks that it reports `consistency` near 1. It also checks a person with larger scatter, which should come out well above 1. This shows the CSV route reads the data the way the filter expects before it is trusted on real data.
- The existing core tests stay green. No paid model calls.

## What I need

- **The export file.** Rasmus exports it from the app (Settings → Export) and gives me its path on this computer. It should not go inside the repo. The more weeks of weigh-ins it holds, the more the figure means. With fewer than about four weeks it is weak, and I will say so.
- **The formula's maintenance estimate** from the app, if handy (optional, see above).

## Relation to the item in Now

The weigh-in noise item (another session, [plan](weigh-in-noise-estimate.md)) keeps `consistency` as a diagnostic and adds the fitted-line scatter estimate. My script computes its own simple version of that estimate, so it does not wait on that item. If that item lands first, the script calls its function instead.
