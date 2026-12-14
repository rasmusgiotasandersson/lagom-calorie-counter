# PLAN.md

The work ahead, and who holds each piece. One line per item: what it is, who holds it, and a link to where its substance lives. The rules are in `.hemvist/AGENTS.md`.

## Now


## Next


## Waiting on

- Decide the three calls in the proposal for water and glycogen as a component of calibration, driven by carbohydrate with a learnt size; without it a simulated diet start is 389 kcal off (Rasmus). → [plan](plans/calibration-water-component.md)
- Decide whether the meal error in calibration should be 0.40 (spread of the log ratio, less driven by two outlying plates) rather than 0.45 (Rasmus). → [architecture.md](architecture.md#how-the-plan-is-made)

## Later

- Check the maximum-likelihood calibration on a longer export of Rasmus's data (at least six weeks), and compare by likelihood with and without the water component (agent, needs the export). → [plan](plans/calibration-by-maximum-likelihood.md#outcome)
- Model the weekend rise in weight (about 0.35% over the week in published data) as a component of the filter instead of noise (agent). → [architecture.md](architecture.md#how-the-plan-is-made)
