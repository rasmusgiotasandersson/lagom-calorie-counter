# PLAN.md

The work ahead, and who holds each piece. One line per item: what it is, who holds it, and a link to where its substance lives. The rules are in `.hemvist/AGENTS.md`.

## Now

- #19 Show the weight trend as a straight line fitted to the weigh-ins in a chosen interval, with the pace per week and per month, the change over the interval, and "no clear change" when the data cannot tell; the interval defaults to the start of the current goal (else the first logged day) until today, with a date picker for each end. Replaces the Kalman-filter trend line on the weight screen; calibration and the export keep the filter (Rasmus, 2026-12-19: the filter is hard to understand and not helpful to users) (Rasmus). → [plan](plans/19-weight-trend-regression.md)

## Next

## Waiting on


## Later

- #11 Check the maximum-likelihood calibration on a longer export of Rasmus's data (at least six weeks, so from mid-January 2027; on 2026-12-14 there were just over two), and compare by likelihood with and without the water component, and read off the glycogen water it learns (agent, needs the export). → [plan](plans/1-calibration-by-maximum-likelihood.md#outcome)
