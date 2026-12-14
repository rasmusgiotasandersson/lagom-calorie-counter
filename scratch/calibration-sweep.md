# Calibration sensitivity sweep

Output of `pnpm --filter @scc/core calibration:sweep`, 2026-12-14, with the formula's error split into the resting rate's and the activity factor's (plans/calibration-formula-error-in-two-parts.md). RMSE is the root-mean-square error of maintenance in kcal/day; coverage is how often the filter's two-standard-error range held the truth. As assumed and messy life: the formula 12% off. Diet start: intake cut from 2,500 to 1,900 kcal after two weeks, carbohydrate staying 45%; low-carb start: the same with carbohydrate falling to 10%. Both carry 2 kg of glycogen water, against the 1.5 the filter starts from. Weigh-ins linger: 0.7 kg of lingering deviation with 0.8 of it left each next day, over drifting maintenance.

Cells: RMSE kcal/day / coverage of 2 standard errors. 100 simulated people each.

| setting | × | as assumed | messy life | diet start | low-carb start | logs 10% low | drifts, 16 weeks | weigh-ins linger |
|---|---|---|---|---|---|---|---|---|
| default | 1 | 153 / 98% | 270 / 98% | 139 / 96% | 201 / 96% | 78 / 99% | 123 / 93% | 110 / 96% |
| no water component | – | 153 / 98% | 278 / 97% | 190 / 88% | 368 / 64% | 79 / 99% | 122 / 94% | 110 / 96% |
| mealErrorShare | 0.5 | 156 / 94% | 273 / 97% | 147 / 94% | 211 / 89% | 80 / 99% | 124 / 89% | 110 / 94% |
| mealErrorShare | 2 | 161 / 100% | 261 / 99% | 116 / 100% | 165 / 100% | 76 / 100% | 125 / 98% | 113 / 100% |
| restingShare | 0.5 | 152 / 98% | 258 / 98% | 135 / 96% | 191 / 97% | 77 / 99% | 123 / 93% | 110 / 96% |
| restingShare | 2 | 161 / 98% | 324 / 97% | 147 / 95% | 220 / 96% | 79 / 99% | 123 / 93% | 110 / 96% |
| activityShare | 0.5 | 154 / 97% | 251 / 98% | 126 / 98% | 173 / 97% | 77 / 100% | 122 / 93% | 110 / 96% |
| activityShare | 2 | 166 / 98% | 367 / 97% | 151 / 95% | 229 / 95% | 79 / 99% | 123 / 93% | 110 / 96% |
| photoBiasShare | 0.5 | 153 / 98% | 267 / 98% | 138 / 96% | 198 / 96% | 78 / 99% | 123 / 93% | 110 / 96% |
| photoBiasShare | 2 | 155 / 98% | 284 / 97% | 142 / 96% | 208 / 96% | 78 / 99% | 123 / 93% | 110 / 96% |
| kcalPerKg | 0.5 | 128 / 96% | 225 / 97% | 181 / 86% | 132 / 96% | 69 / 99% | 145 / 86% | 132 / 91% |
| kcalPerKg | 2 | 203 / 98% | 281 / 100% | 381 / 72% | 425 / 75% | 118 / 99% | 141 / 93% | 140 / 96% |
| driftKcalPerDay | 0.5 | 153 / 97% | 268 / 97% | 139 / 95% | 201 / 95% | 79 / 99% | 125 / 80% | 109 / 92% |
| driftKcalPerDay | 2 | 154 / 99% | 282 / 98% | 141 / 99% | 198 / 97% | 79 / 100% | 130 / 98% | 132 / 99% |
| waterKg | 0.5 | 152 / 98% | 275 / 97% | 157 / 95% | 232 / 92% | 79 / 99% | 122 / 93% | 110 / 96% |
| waterKg | 2 | 159 / 98% | 263 / 99% | 123 / 99% | 149 / 100% | 78 / 100% | 124 / 93% | 110 / 97% |
| waterSdKg | 0.5 | 153 / 98% | 267 / 98% | 132 / 97% | 146 / 100% | 77 / 99% | 123 / 93% | 110 / 96% |
| waterSdKg | 2 | 154 / 97% | 277 / 97% | 151 / 97% | 227 / 93% | 79 / 99% | 122 / 92% | 110 / 96% |
| waterDays | 0.5 | 153 / 97% | 273 / 97% | 148 / 95% | 243 / 87% | 78 / 99% | 122 / 93% | 110 / 96% |
| waterDays | 2 | 152 / 99% | 272 / 97% | 142 / 96% | 189 / 98% | 78 / 99% | 123 / 92% | 110 / 96% |
