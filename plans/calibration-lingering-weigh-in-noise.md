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
