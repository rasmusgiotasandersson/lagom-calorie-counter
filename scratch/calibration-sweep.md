# Calibration sensitivity sweep

Output of `pnpm --filter @scc/core calibration:sweep`, 2026-12-14, with the meal error at 0.40 (plans/calibration-by-maximum-likelihood.md). RMSE is the root-mean-square error of maintenance in kcal/day; coverage is how often the filter's two-standard-error range held the truth.

Cells: RMSE kcal/day / coverage of 2 standard errors. 100 simulated people each.

| setting | × | as assumed | messy life | diet start | logs 10% low | drifts, 16 weeks |
|---|---|---|---|---|---|---|
| default | 1 | 149 / 95% | 252 / 97% | 403 / 14% | 76 / 99% | 120 / 93% |
| mealErrorShare | 0.5 | 152 / 90% | 253 / 97% | 445 / 4% | 78 / 99% | 121 / 89% |
| mealErrorShare | 2 | 180 / 100% | 249 / 99% | 296 / 79% | 84 / 100% | 123 / 98% |
| formulaShare | 0.5 | 176 / 88% | 269 / 97% | 318 / 24% | 79 / 100% | 120 / 93% |
| formulaShare | 2 | 159 / 96% | 310 / 97% | 461 / 8% | 77 / 99% | 120 / 94% |
| photoBiasShare | 0.5 | 150 / 95% | 252 / 97% | 393 / 14% | 76 / 99% | 120 / 93% |
| photoBiasShare | 2 | 149 / 96% | 257 / 97% | 428 / 10% | 76 / 99% | 120 / 93% |
| kcalPerKg | 0.5 | 126 / 94% | 204 / 97% | 91 / 97% | 66 / 100% | 147 / 85% |
| kcalPerKg | 2 | 204 / 93% | 280 / 100% | 835 / 0% | 115 / 97% | 139 / 91% |
| driftKcalPerDay | 0.5 | 150 / 94% | 251 / 97% | 399 / 9% | 79 / 99% | 123 / 80% |
| driftKcalPerDay | 2 | 148 / 97% | 260 / 98% | 414 / 28% | 77 / 100% | 130 / 98% |
