# Calibration constants: provenance, sensitivity, adaptivity

## What it is about

`packages/core/src/calibration.ts` runs on about a dozen hand-chosen constants (weigh-in scatter, intake error per day, drift of maintenance, the water allowance, the formula's error). None has a recorded source, and the simulated people in `planning.test.ts` use the same numbers the filter assumes, so the tests show the filter is right when its assumptions hold and say nothing about when they do not. Rasmus asked that each constant be either grounded in empirical data or made adaptive; the agent's view is that adapting all of them cannot be identified from one person's data, so the work sorts them first.

## What will change

1. `calibrate` takes its constants as a parameter object (`CalibrationParams`, with the current values as the default), so they can be varied by tests and tools. No behaviour change.
2. A sensitivity sweep (a script under `tools/`): each constant at half and double, over simulated people, reporting the error of maintenance and how often the stated uncertainty covers the truth. This says which constants matter.
3. Adversarial simulations in the tests: the person's noise differs from what the filter assumes (more weigh-in scatter, larger intake error, a logging bias that lasts for weeks). The filter must degrade gracefully, and say so through its own uncertainty.
4. A consistency diagnostic: the average squared normalised innovation (the surprise of each weigh-in, in units of the filter's own predicted spread; about 1 when the noise settings are right), returned by `calibrate`.
5. Provenance: a table in `architecture.md` marking each constant as sourced, derived from the model benchmark, or a guess.
6. Decided by the sweep: adapt the weigh-in scatter from the person's own residuals with shrinkage toward the prior, and derive the intake-error constants from the benchmark's weekly error. Only done for constants the sweep shows matter.

## How it is checked

Existing calibration tests stay green with the default parameters. The sweep and adversarial results are written up in `architecture.md` or `spec.md` where they change what is claimed. No paid model calls.

## To decide

Whether the diagnostic should surface in the app (settings) or stay a developer tool. Starts as a developer tool.
