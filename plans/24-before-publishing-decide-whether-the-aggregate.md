# #24 Before publishing: weigh-in figures and redistribution of bundled data

Scope: project

## What this is

Two checks Rasmus wants settled before he makes this repository public (making it public stays his switch). They came out of the privacy read-through in [#23](23-prepare-to-publish.md), which prepared the project for publishing and left these for him to decide.

1. **Rasmus's own weigh-in figures.** A few plan pages state aggregate numbers taken from his own weight and intake data. They are health data about him, small and summed up rather than raw. The question is whether they stay as written, are made vaguer, or are removed.
2. **Bundled third-party data.** The repository holds data it did not create: photos from the Nutrition5k dataset (a public set of photographed cafeteria plates with weighed ingredients, made by Google Research) used by the model benchmark, and the food database `apps/mobile/assets/data/foods.db` built from Livsmedelsverket (the Swedish Food Agency) and USDA (the US Department of Agriculture) data. The question is whether those sources' terms allow handing the data on to anyone who clones the repository or installs the app.

The item is Rasmus's to decide: the plan line names him, and `PLAN.md` holds it under "Waiting on".

## What we know

**The weigh-in figures**
- [plans/23-prepare-to-publish.md](23-prepare-to-publish.md) (its Outcome, privacy read-through, point 1) lists where they are: [plans/1-calibration-by-maximum-likelihood.md](1-calibration-by-maximum-likelihood.md) states a few aggregate figures (under its "export of 2026-12-10" bullet; now removed). `PLAN.md`, `DONE.md` and plans 5 and 6 only mention that his data export exists or is wanted. I re-read plan 1 and the other mentions on 2026-12-21 and they match that description. I did not search every file for other figures.
- The same page says the figures "are in the history too", so editing the pages now does not remove them from earlier commits. Removing them from history would mean rewriting it, as was done for `transcripts/` in #23 (git-filter-repo, a force-push, changed commit hashes, a backup bundle first). That rewrite is the only way I can see to take them out of history; no document discusses it for these figures.
- Plan 1 says "Only aggregate figures go into the repo": that was the working rule when the figures were written.
- The calibration's own results on his data are, in the plan's wording, a sanity check rather than a test (plan 6); the figures are not used by any code or test that I saw.

**Nutrition5k photos**
- 15 JPEG photos are tracked under `tools/model-bench/bench/report/photos/`, about 750 KB in all; they are downscaled copies placed there by the report step ([tools/model-bench/README.md](../tools/model-bench/README.md), line 60). The full image cache is in `.cache/`, which `.gitignore` excludes.
- `tools/model-bench/README.md` (line 73), `bench/manifest.json` (`"license": "CC BY 4.0"`), `bench/report/report.md` and `bench/report/data/README.md` all state the dataset is licensed CC BY 4.0 and credit Google Research and the paper (Thames et al., CVPR 2021). CC BY 4.0 (Creative Commons Attribution) lets anyone copy and redistribute with credit, a link to the licence and a note of changes. The photos are downscaled, which counts as a change.
- The manifest also carries truth values (kcal, mass, ingredient weights) for 80 dishes derived from the dataset, and `bench/report/data/*.csv` carry derived columns.

**Food database**
- [spec.md](../spec.md) (the Food data section, lines 73-74) states Livsmedelsverket's Livsmedelsdatabasen is licensed CC BY 4.0 and that an on-device copy is allowed "if the app credits the Swedish Food Agency", and that USDA FoodData Central's Foundation and SR Legacy sets are CC0 (public domain, no conditions).
- The app credits Livsmedelsverket in its settings (`apps/mobile/src/app/settings.tsx:231`, string `attribution.livsmedelsverket`). I found no credit for USDA, and none is needed if the data is CC0.
- `foods.db` is 7.4 MB and is built by `tools/food-import`; it holds 2,606 Livsmedelsverket foods and 6,686 USDA foods (spec.md, line 76), with machine-translated Swedish names for the USDA foods and a model-judged list of which USDA foods repeat Livsmedelsverket ones (`tools/food-import/data/usda-sv.json`, `usda-twins.json`).
- Open Food Facts (ODbL) is deliberately not bundled: products are looked up online one at a time and only the user's own are stored (spec.md, line 78). So it is outside this item's question about bundled data.
- spec.md line 278 already lists "Check the licenses of the food database and other data sources for commercial-use terms before relying on them" as an open item, so the question was raised earlier than #23.

## What we do not know yet

- **Whether Rasmus wants the weigh-in figures kept, generalised or removed.** His call alone; no document records a leaning. My guess, marked as a guess: the three figures are small and say little that identifies anything, so keeping them is defensible, but I do not know how he feels about health data being public, and the history question (below) is part of the same decision.
- **Whether removing them should include history.** Editing the pages is cheap. Rewriting history again costs changed hashes, another force-push and broken saved links. Rasmus decides; the documents are silent.
- **Whether the licence statements in our documents are accurate.** Every "CC BY 4.0" and "CC0" above is a claim copied into our own files; nothing in the repository records that someone read the sources' current terms. What would settle it: reading the licence text on the Nutrition5k repository and dataset page, the Livsmedelsverket dataportal terms, and USDA FoodData Central's licence page, with the date read. An agent can do that research; Rasmus judges what it finds. I have not done it, so I cannot say whether, for example, the Nutrition5k photos carry extra conditions (the set is hosted by Google, and a dataset licence can differ from a code licence).
- **Whether Livsmedelsverket's terms cover a modified, derived database.** The `foods.db` mixes sources, adds machine translations and drops some foods. CC BY 4.0 allows adaptations if changes are indicated; whether the current credit string says enough (it names the agency; I have not checked whether it links the licence or notes the changes) is unchecked.
- **Whether the app's in-app credit is enough for what the repository holds.** The credit shows in the app's settings; the repository's `README.md` and `LICENSE` (MIT, Rasmus's code) do not, as far as I read, say that the data files are under other licences. I did not read the README in full for this. Unknown whether a data-licences notice is wanted.
- **Whether the MIT licence on the repository needs a carve-out for the bundled data.** MIT covers Rasmus's code; the data keeps its own licences. No document says how that is stated. Open.
- **Whether the other tracked images and data have the same issue.** I looked only at the photos and `foods.db`. App icons are Rasmus's own as far as I know (unchecked). The benchmark's other derived tables and charts are presumably covered by CC BY credit.
- **Whether 2026-12-21's `deliverables.toml` Soredia mention** (the third point in #23) is related: it is not part of this item and I have left it.

## What could come first once it is picked up

1. Rasmus says which way he leans on the weigh-in figures (keep, generalise, remove), and whether history is in scope. Smallest first step, and only he can take it.
2. An agent reads the three sources' licence texts (Nutrition5k, Livsmedelsverket, USDA), records the exact terms and the date read in a short note, and compares them with what spec.md and the READMEs claim. Research only; no file changes beyond the note.
3. From that, list the gaps: credits missing or incomplete (for example a CC BY notice in the benchmark report and a data-sources note in the repository README), and whether any source forbids redistributing as bundled.
4. Only then edit documents or the app's credit text, each change in its own commit, with Rasmus's decision logged in `DECISIONS.md`.

This page is a first look, not a plan to carry out. The item is not claimed and stays under Waiting on in `PLAN.md`.

## Outcome

Done 2026-12-21. Rasmus decided that his weigh-in data is private and must not be public, aggregate figures included, and that official data may be redistributed if the licences allow it. The figures were removed from the plan pages and `architecture.md`, the example trend sentence in [plans/19-weight-trend-regression.md](19-weight-trend-regression.md) (which looked like his own numbers) was made generic, and history was rewritten to remove them from earlier commits (a backup bundle was taken first). Licences, read from the sources' own pages on 2026-12-21: Livsmedelsverket's open data is CC BY 4.0 (credit the agency), USDA FoodData Central is CC0, and Nutrition5k is CC BY 4.0 by Google Research (confirmed only through its listings and a mirror, not the dataset's own repository page). `README.md` now has a data-sources and licences note and says MIT covers the code, not the data. Not checked: whether the machine-translated Swedish names or the model-judged "twin" list raise any licence question beyond attribution, and the Nutrition5k licence on Google's own repository.
