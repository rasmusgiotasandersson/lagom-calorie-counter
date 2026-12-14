# Calibration sensitivity sweep

Output of `pnpm --filter @scc/core calibration:sweep`, 2026-12-14, after the maximum-likelihood recast (plans/calibration-by-maximum-likelihood.md). RMSE is the root-mean-square error of maintenance in kcal/day; coverage is how often the filter's two-standard-error range held the truth.

Cells: RMSE kcal/day / coverage of 2 standard errors. 100 simulated people each.

| setting | × | as assumed | messy life | diet start | logs 10% low | drifts, 16 weeks |
|---|---|---|---|---|---|---|
| default | 1 | 158 / 92% | 250 / 97% | 384 / 15% | 86 / 99% | 130 / 70% |
| mealErrorShare | 0.5 | 159 / 87% | 251 / 97% | 438 / 3% | 89 / 83% | 133 / 43% |
| mealErrorShare | 2 | 199 / 100% | 248 / 98% | 262 / 91% | 96 / 100% | 131 / 95% |
| formulaShare | 0.5 | 195 / 80% | 272 / 92% | 281 / 26% | 96 / 93% | 129 / 66% |
| formulaShare | 2 | 166 / 95% | 305 / 97% | 455 / 8% | 87 / 99% | 131 / 70% |
| photoBiasShare | 0.5 | 161 / 92% | 252 / 97% | 372 / 16% | 86 / 99% | 130 / 70% |
| photoBiasShare | 2 | 156 / 95% | 253 / 97% | 414 / 12% | 86 / 99% | 130 / 69% |
| kcalPerKg | 0.5 | 140 / 92% | 199 / 97% | 93 / 97% | 73 / 99% | 150 / 57% |
| kcalPerKg | 2 | 209 / 93% | 281 / 100% | 793 / 0% | 121 / 94% | 137 / 74% |
