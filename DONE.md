# DONE.md

The work that has been finished or given up, newest first: each item's line as it stood in `PLAN.md`, with the date it left the plan, and its plan file, which keeps how and why. The rules are in `.hemvist/AGENTS.md`.

- **2026-12-14** · Dropped · #9 Model the weekend rise in weight (about 0.35% over the week in published data) as a component of the filter instead of noise (agent). → [architecture.md](architecture.md#how-the-plan-is-made) The rise follows from what is eaten at the weekend, which the filter already models through intake (tissue) and carbohydrate (glycogen water and gut content), so it needs no dynamics of its own (Rasmus).
- **2026-12-14** · Done · #8 Give each meal an error by where its amounts came from: photo, words or stated (Claude). → [plan](plans/8-calibration-meal-error-by-amount-source.md)
- **2026-12-14** · Done · #7 Split the formula's error into the resting-rate error and the activity-factor error, from the literature (Claude, with a research subagent). → [plan](plans/7-calibration-formula-error-in-two-parts.md)
- **2026-12-14** · Done · #6 Model lingering weigh-in deviations (AR(1)) in calibration, fitted by maximum likelihood (Claude). → [plan](plans/6-calibration-lingering-weigh-in-noise.md)
- **2026-12-14** · Done · #5 Build water and glycogen as a component of calibration, driven by carbohydrate with a learnt size (Claude). → [plan](plans/5-calibration-water-component.md)
- **2026-12-14** · Done · #4 Decide whether the meal error in calibration should be 0.40 (spread of the log ratio, less driven by two outlying plates) rather than 0.45 (Rasmus). 0.40, set the same day. → [architecture.md](architecture.md#how-the-plan-is-made)
- **2026-12-14** · Done · #3 Recast calibration as maximum likelihood: noise levels learnt from the person's data, intake precision from the benchmark, every remaining number with its origin stated (agent). → [plan](plans/1-calibration-by-maximum-likelihood.md)
- **2026-12-14** · Dropped · #2 Source or replace the water allowance and the formula's error share in calibration (agent). Covered by the maximum-likelihood recast: the water rule leaves the baseline and the prior's spread gets stated origins. → [plan](plans/1-calibration-by-maximum-likelihood.md)
- **2026-12-14** · Dropped · #1 Read the calibration `consistency` figure off Rasmus's own weigh-in and intake history (agent, needs Rasmus's data export). Replaced by reading the fitted noise levels and the likelihood of the new model off the same export. → [plan](plans/1-calibration-by-maximum-likelihood.md)
