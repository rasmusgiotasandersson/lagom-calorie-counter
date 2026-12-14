# Calibration sensitivity sweep

Output of `pnpm --filter @scc/core calibration:sweep`, 2026-12-14, with the glycogen water component (plans/calibration-water-component.md). RMSE is the root-mean-square error of maintenance in kcal/day; coverage is how often the filter's two-standard-error range held the truth. Diet start: intake cut from 2,500 to 1,900 kcal after two weeks, carbohydrate staying 45%; low-carb start: the same with carbohydrate falling to 10%. Both carry 2 kg of glycogen water, against the 1.5 the filter starts from.

Cells: RMSE kcal/day / coverage of 2 standard errors. 100 simulated people each.

| setting | × | as assumed | messy life | diet start | low-carb start | logs 10% low | drifts, 16 weeks |
|---|---|---|---|---|---|---|---|
| default | 1 | 154 / 95% | 250 / 97% | 129 / 96% | 179 / 95% | 75 / 100% | 122 / 93% |
| no water component | – | 150 / 95% | 254 / 97% | 179 / 87% | 438 / 7% | 78 / 99% | 121 / 93% |
| mealErrorShare | 0.5 | 157 / 90% | 252 / 97% | 144 / 89% | 200 / 84% | 78 / 98% | 123 / 89% |
| mealErrorShare | 2 | 187 / 99% | 246 / 99% | 94 / 100% | 131 / 100% | 80 / 100% | 124 / 98% |
| formulaShare | 0.5 | 181 / 88% | 268 / 97% | 101 / 99% | 126 / 99% | 79 / 100% | 121 / 92% |
| formulaShare | 2 | 165 / 95% | 309 / 97% | 149 / 95% | 223 / 89% | 77 / 99% | 122 / 93% |
| photoBiasShare | 0.5 | 156 / 94% | 251 / 97% | 125 / 96% | 172 / 95% | 75 / 100% | 122 / 93% |
| photoBiasShare | 2 | 154 / 95% | 255 / 97% | 137 / 96% | 197 / 93% | 76 / 99% | 122 / 93% |
| kcalPerKg | 0.5 | 129 / 95% | 203 / 97% | 183 / 79% | 135 / 95% | 66 / 100% | 147 / 85% |
| kcalPerKg | 2 | 211 / 93% | 279 / 100% | 355 / 64% | 348 / 83% | 114 / 98% | 142 / 91% |
| driftKcalPerDay | 0.5 | 155 / 93% | 249 / 97% | 128 / 95% | 179 / 93% | 78 / 99% | 124 / 80% |
| driftKcalPerDay | 2 | 154 / 97% | 258 / 98% | 134 / 99% | 179 / 99% | 78 / 100% | 133 / 98% |
| waterKg | 0.5 | 152 / 95% | 252 / 97% | 145 / 94% | 204 / 91% | 77 / 99% | 122 / 93% |
| waterKg | 2 | 162 / 96% | 249 / 99% | 114 / 99% | 140 / 99% | 74 / 100% | 123 / 93% |
| waterSdKg | 0.5 | 155 / 95% | 250 / 98% | 123 / 96% | 135 / 99% | 74 / 100% | 123 / 93% |
| waterSdKg | 2 | 154 / 95% | 252 / 97% | 139 / 98% | 199 / 93% | 77 / 99% | 122 / 92% |
| waterDays | 0.5 | 154 / 95% | 251 / 97% | 137 / 95% | 213 / 88% | 76 / 100% | 121 / 93% |
| waterDays | 2 | 153 / 95% | 251 / 97% | 132 / 96% | 194 / 93% | 76 / 100% | 122 / 92% |
