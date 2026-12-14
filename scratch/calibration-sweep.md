# Calibration sensitivity sweep

Output of `pnpm --filter @scc/core calibration:sweep`, 2026-12-14, with the lingering weigh-in deviation (plans/calibration-lingering-weigh-in-noise.md). RMSE is the root-mean-square error of maintenance in kcal/day; coverage is how often the filter's two-standard-error range held the truth. Diet start: intake cut from 2,500 to 1,900 kcal after two weeks, carbohydrate staying 45%; low-carb start: the same with carbohydrate falling to 10%. Both carry 2 kg of glycogen water, against the 1.5 the filter starts from. Weigh-ins linger: 0.7 kg of lingering deviation with 0.8 of it left each next day, over drifting maintenance.

Cells: RMSE kcal/day / coverage of 2 standard errors. 100 simulated people each.

| setting | × | as assumed | messy life | diet start | low-carb start | logs 10% low | drifts, 16 weeks | weigh-ins linger |
|---|---|---|---|---|---|---|---|---|
| default | 1 | 159 / 97% | 251 / 98% | 122 / 99% | 164 / 98% | 77 / 100% | 122 / 93% | 110 / 96% |
| no water component | – | 154 / 96% | 255 / 97% | 167 / 92% | 264 / 83% | 79 / 99% | 122 / 93% | 109 / 96% |
| mealErrorShare | 0.5 | 154 / 95% | 253 / 98% | 133 / 95% | 176 / 93% | 78 / 99% | 124 / 89% | 110 / 94% |
| mealErrorShare | 2 | 190 / 100% | 248 / 100% | 92 / 100% | 125 / 100% | 82 / 100% | 124 / 98% | 112 / 100% |
| formulaShare | 0.5 | 208 / 89% | 270 / 97% | 92 / 99% | 108 / 100% | 83 / 100% | 122 / 92% | 109 / 96% |
| formulaShare | 2 | 158 / 98% | 304 / 97% | 145 / 96% | 215 / 96% | 79 / 99% | 123 / 93% | 110 / 96% |
| photoBiasShare | 0.5 | 165 / 97% | 253 / 98% | 118 / 99% | 157 / 98% | 77 / 100% | 122 / 93% | 110 / 96% |
| photoBiasShare | 2 | 152 / 98% | 254 / 98% | 132 / 98% | 184 / 97% | 77 / 99% | 123 / 93% | 110 / 96% |
| kcalPerKg | 0.5 | 130 / 96% | 204 / 97% | 167 / 89% | 120 / 97% | 67 / 100% | 145 / 86% | 132 / 90% |
| kcalPerKg | 2 | 221 / 96% | 281 / 100% | 252 / 90% | 254 / 97% | 115 / 100% | 138 / 93% | 133 / 96% |
| driftKcalPerDay | 0.5 | 161 / 95% | 251 / 97% | 120 / 97% | 163 / 97% | 79 / 99% | 125 / 80% | 109 / 92% |
| driftKcalPerDay | 2 | 153 / 99% | 257 / 99% | 128 / 99% | 168 / 100% | 78 / 100% | 130 / 98% | 132 / 99% |
| waterKg | 0.5 | 156 / 97% | 253 / 97% | 137 / 96% | 189 / 96% | 78 / 99% | 122 / 93% | 110 / 96% |
| waterKg | 2 | 170 / 99% | 250 / 99% | 107 / 99% | 119 / 100% | 77 / 100% | 124 / 93% | 110 / 97% |
| waterSdKg | 0.5 | 160 / 97% | 251 / 99% | 117 / 99% | 121 / 100% | 77 / 100% | 123 / 93% | 109 / 96% |
| waterSdKg | 2 | 158 / 97% | 253 / 97% | 132 / 98% | 183 / 97% | 78 / 99% | 122 / 92% | 110 / 96% |
| waterDays | 0.5 | 158 / 96% | 252 / 97% | 131 / 96% | 199 / 93% | 78 / 100% | 122 / 93% | 110 / 96% |
| waterDays | 2 | 158 / 96% | 253 / 97% | 124 / 99% | 147 / 100% | 77 / 100% | 123 / 92% | 110 / 97% |
