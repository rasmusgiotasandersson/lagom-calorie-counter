# Calibration sensitivity sweep

Output of `pnpm --filter @scc/core calibration:sweep`, 2026-12-14, after the maximum-likelihood recast with drift kept (plans/calibration-by-maximum-likelihood.md). RMSE is the root-mean-square error of maintenance in kcal/day; coverage is how often the filter's two-standard-error range held the truth.

Cells: RMSE kcal/day / coverage of 2 standard errors. 100 simulated people each.

| setting | × | as assumed | messy life | diet start | logs 10% low | drifts, 16 weeks |
|---|---|---|---|---|---|---|
| default | 1 | 157 / 95% | 251 / 97% | 389 / 19% | 82 / 99% | 126 / 93% |
| mealErrorShare | 0.5 | 159 / 88% | 253 / 97% | 442 / 6% | 85 / 99% | 127 / 89% |
| mealErrorShare | 2 | 196 / 100% | 248 / 99% | 268 / 93% | 92 / 100% | 129 / 98% |
| formulaShare | 0.5 | 187 / 88% | 269 / 97% | 300 / 33% | 86 / 100% | 125 / 93% |
| formulaShare | 2 | 167 / 96% | 309 / 97% | 454 / 14% | 84 / 99% | 126 / 93% |
| photoBiasShare | 0.5 | 159 / 95% | 252 / 97% | 379 / 20% | 82 / 99% | 126 / 93% |
| photoBiasShare | 2 | 156 / 96% | 256 / 97% | 417 / 16% | 82 / 99% | 126 / 93% |
| kcalPerKg | 0.5 | 139 / 93% | 202 / 97% | 96 / 97% | 72 / 99% | 153 / 87% |
| kcalPerKg | 2 | 207 / 93% | 280 / 100% | 819 / 1% | 119 / 97% | 140 / 93% |
| driftKcalPerDay | 0.5 | 158 / 92% | 250 / 97% | 385 / 16% | 85 / 99% | 127 / 81% |
| driftKcalPerDay | 2 | 156 / 97% | 259 / 98% | 401 / 37% | 82 / 100% | 137 / 98% |
