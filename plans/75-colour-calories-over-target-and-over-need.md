# #75 Colour calories over the target and over the energy need

Scope: project

## What this is about

Rasmus, 2026-12-30: today's calories should show what goes over the target in orange or yellow and what goes over the energy need in red, or something along those lines, possibly rethought for gaining and maintaining. Everything should be related both to the goal and to the status quo.

Two lines are compared with: the **target** (the day's adjusted target, what serves the goal) and the **need** (the calibrated maintenance, what keeps weight as it is).

## What it departs from

The brand record says that over budget is shown in ink and words, never red, red being kept for errors, and that the app must never make anyone feel graded ([brand.md](../brand/brand.md)). The bar's own rule is that nothing about eating is an alarm. Colouring the overshoot gives up part of that: a day over reads at a glance, and reads more like a verdict. Building this means changing those rules.

## Proposal

The bar keeps its colour up to the target, and only the part beyond a line takes another colour. A tick on the bar marks the need. The words under it name both: "180 over target · 320 under need".

| Goal | Up to the target | Over the target, under the need | Over both |
| --- | --- | --- | --- |
| Lose | petrol | amber: losing, but slower than planned | red: more than the body used |
| Maintain | petrol | (the two are about one line) amber within 200 kcal over | red beyond that |
| Gain | petrol | amber: gaining faster than planned | amber |

- **Gaining** has no red: eating over is the direction wanted. Falling short is the failure, and is not coloured while the day runs, since a morning is always short. A day that is over and ended under the need could be marked; left out at first.
- **A day with calories saved up** can have a target above the need. Up to the target it stays petrol: it is within the week's plan. The tick still shows where the need is.
- **The week** gets the same treatment against its budget and the week's need, and so do the bars of the calorie history, which already draws both lines.
- **Baseline weeks** have a need and no target: no colour, only the words.

## Needs deciding (Rasmus)

- Whether to build this, giving up "never red".
- Red over the need, or a deeper orange, which keeps red for errors. Recommended: deeper orange.
- The 200 kcal margin for maintaining, a judgement with no source behind it.

## How it will be checked

Tests of which part of a bar gets which colour, for each goal and with a target above the need. On the phone, light and dark, with the colours' contrast against the bar checked.
