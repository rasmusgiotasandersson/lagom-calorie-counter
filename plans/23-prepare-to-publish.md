# #23 Prepare this project to be made public

Scope: project

## What this is about

Rasmus asked on 2026-12-21 for this project to be made ready to publish, without publishing it: making it public stays his switch. He also decided that conversations leave every project's repository and stay on the computer, backed up to a private repository of their own (Hemvist core's [#53](https://github.com/rasmusgiotasandersson/hemvist-core/blob/main/plans/53-conversations-stay-local.md)).

## What will change

- The conversations leave the history: `transcripts/` is removed from every commit, after a backup bundle and a copy of the folder, and the private GitHub repository is force-pushed. The folder stays on this computer, ignored, and goes to its own private side repository.
- A licence where there is none (MIT, as Rasmus's other public repositories), and a `## Working together` section in the root `AGENTS.md`, Rasmus as maintainer.
- What this project needs besides (below, under Outcome).
- A read-through of the tracked files for anything personal, listed for Rasmus to decide on.
- Rasmus's decision in `DECISIONS.md`.

## How it is checked

No commit holds `transcripts/`; the working folder's files are unchanged; the project's own tests pass.

## What needs deciding

What the read-through finds, if anything.

## Outcome

Done as planned. `transcripts/` was removed from every commit with git-filter-repo, after a copy of the folder to `~/hemvist-transcripts-2026-12-21/simple-calorie-counter/` and a backup bundle, `~/hemvist-backup-2026-12-21-before-transcripts-simple-calorie-counter.bundle`; the folder is back on disk unchanged (checked by checksum), ignored by `.gitignore`, and no commit holds it. Commit hashes changed, so saved links to older commits no longer resolve. The private GitHub repository was force-pushed. An MIT `LICENSE`, a `README.md` and a `Working together` section were added. The side repository for the conversations is made separately, with the core's `transcripts.py backup --create`. Rasmus's decision is in `DECISIONS.md`.

**Privacy read-through** of the tracked files (the conversations no longer among them), for Rasmus to decide on: (1) plan pages hold aggregate figures from Rasmus's own weigh-ins: `plans/1-calibration-by-maximum-likelihood.md` (a short export, the fitted morning scatter, maintenance close to the old filter's), and `PLAN.md`, `DONE.md` and plans 5 and 6 mention his data export; the figures are health data about him, small and aggregate, and are in the history too, so keeping or generalising them is his call. (2) Bundled third-party data: the benchmark's Nutrition5k photos (CC BY 4.0, credited in `tools/model-bench/README.md`) and the food database in `apps/mobile/assets/data/foods.db` (Livsmedelsverket, credited in the app's settings, and USDA); worth checking their terms allow redistributing them before publishing. (3) `deliverables.toml`'s first comment still calls the app Soredia.
