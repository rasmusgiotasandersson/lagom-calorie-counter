# Weigh-in noise from a fitted trend

## What it is about

Calibration scales its weigh-in scatter to the person by reading how surprised the filter was by their weigh-ins (`consistency`). That number reflects every misfit in the model, not only the scale. Rasmus proposed the model-free alternative: assume the real weight is flat or changing linearly within a week, fit that line, and take the variance of the weigh-ins around it as the measurement noise.

## What will change

1. A function in `packages/core` that estimates the scatter from the weigh-ins alone: a straight line through each week's weigh-ins (windows of seven days from the first one, at least four weigh-ins, morning ones only), variance on the degrees of freedom left, gross outliers dropped, the median over weeks (corrected for the median of a variance being low), shrunk toward the set value as the surprise-based scaling is now (`scatterPriorWeighIns`).
2. `calibrate` uses it instead of the second pass: one run of the filter with the scatter scaled by it. `consistency` stays, as a diagnostic only.
3. The simulated people gain a weekly rhythm (weight higher at weekends) so the estimator is tried against noise that is not white.
4. Compared with the current method on the same simulated people before it replaces it; kept only if no worse.

## How it is checked

The existing calibration tests and the adversarial ones stay green; the typo test still holds; the sweep is rerun and its output saved. No paid model calls.

## Not part of this

The water-shift model (two follow-ups already on the plan) and the weekday rhythm as a modelled component rather than noise.
