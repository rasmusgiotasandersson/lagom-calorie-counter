# PLAN.md

The work ahead, and who holds each piece. One line per item: what it is, who holds it, and a link to where its substance lives. The rules are in `.hemvist/AGENTS.md`.

## Now

- Model lingering weigh-in deviations (AR(1)) in calibration, fitted by maximum likelihood (Claude). → [plan](plans/calibration-lingering-weigh-in-noise.md)
- Split the formula's error into the resting-rate error and the activity-factor error, from the literature (Claude, with a research subagent). → [plan](plans/calibration-formula-error-in-two-parts.md)

## Next

- Give each meal an error by where its amounts came from: photo, words or stated (Claude). → [plan](plans/calibration-meal-error-by-amount-source.md)

## Waiting on


## Later

- Check the maximum-likelihood calibration on a longer export of Rasmus's data (at least six weeks, so from mid-January 2027; on 2026-12-14 there were just over two), and compare by likelihood with and without the water component, and read off the glycogen water it learns (agent, needs the export). → [plan](plans/calibration-by-maximum-likelihood.md#outcome)
- Model the weekend rise in weight (about 0.35% over the week in published data) as a component of the filter instead of noise (agent). → [architecture.md](architecture.md#how-the-plan-is-made)
