# Lingering weigh-in deviations in calibration

## What it is about

Calibration takes every weigh-in's deviation from the trend as independent of the day before. Real deviations linger: salt, gut content, a hard week of training, a menstrual cycle. If they do, daily weigh-ins are worth fewer independent measurements than the filter believes, and it is too sure of itself. With a share φ of yesterday's deviation left today, the lingering part is worth (1 − φ)/(1 + φ) as many measurements: a third at φ = 0.5.

Whether Rasmus's weigh-ins linger cannot be tested on 16 days. A simulated test on detrended daily weigh-ins (5% level) finds φ = 0.5 in 15–39% of cases at 16 days, 37–88% at 42 and 74–100% at 84, the lower figure when half the scatter lingers and the higher when all does. An AR(1) fit by ChatGPT on Rasmus's 16 days that found no correlation is therefore what one expects either way.

## What will change

- A fifth unknown in the filter: a lingering deviation e, with e(t+1) = φ·e(t) + new noise, whose spread and φ are fitted by maximum likelihood like the weigh-in scatter. A weigh-in is read as tissue + water + e + scatter. With φ near zero or a small spread it does nothing.
- Simulated people get an optional lingering deviation.
- A diagnostic: block averages of the filter's standardized innovations (a weigh-in minus what the filter predicted, divided by the spread of that prediction). Without lingering, the variance of block means falls as 1/b with block length b.

## How it is checked

- People without lingering: the same error and coverage as now.
- People with lingering (φ 0.5 and 0.8, half or all of the scatter): coverage back near 95%, against what it falls to without the component.
- The time a calibration takes, on six months of data.
- On Rasmus's export, from about six weeks: φ and the block averages, as a sanity check rather than a test.

## Outcome

Built as planned on 2026-12-14, on Rasmus's go. E is the fifth unknown in `core/calibration.ts`. Its spread and persistence are fitted with the weigh-in scatter by coordinate-wise golden-section search, at most 12 rounds. `fit.lingering` reports them, `fit.innovations` reports the standardized innovations, and `blockVariance` computes block averages over them. To keep the search fast, the filter's per-day inputs are worked out once (`prepare`) and the matrix arithmetic is plain loops: six months take about 7 ms, against 14 ms before.

Simulated over 16 weeks with drifting maintenance:

| Weigh-ins | Before (error / coverage) | With the lingering deviation |
|---|---|---|
| Independent | 122 kcal / 93% | 122 / 93% |
| Half the scatter lingering, φ 0.5 | 107 / 95% | 103 / 96% |
| Half lingering, φ 0.8 | 116 / 94% | 107 / 96% |
| All lingering, φ 0.8 | 131 / 89% | 110 / 96% |
| All lingering, φ 0.9 | 141 / 86% | 112 / 96% |

What turned out differently from the plan:

- **Today's own weigh-ins are left out of the prediction used to check a weigh-in for typos.** A test failed on it: with one weigh-in a day, a few weeks can put almost all the scatter in the lingering deviation and leave the scale's own scatter near zero. A second weigh-in on the same day would then be judged by that alone, and an honest one questioned. The prediction is now made from the days before.
- **The cost where nothing lingers is a slightly wider range in the first weeks**, not none: 97% coverage at four weeks against 95%, and the error 159 against 154 kcal. The ridge between scatter and lingering with small φ is not resolved by a few weeks of data.
- **With the water component turned off, the lingering deviation takes up part of the water.** A low-carbohydrate start without it is now 264 kcal off rather than 438, so the water test compares the component against its absence rather than against a fixed figure.

Commits: 5751a58 (claim), and the commit that adds this outcome.
