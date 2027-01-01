# #96 Amounts that cannot be judged one by one are judged together

Scope: project

## What this is about

Rasmus, 2027-01-01: a photo of a bowl of cereal and yoghurt, plus the barcodes of both, should give two rows whose amounts come from the photo. Today the result depends on the order: scanned first, the products keep a standard portion; scanned after estimating, they come on top of the rows read from the photo. His rule, which holds for every food however it got into the meal, with no special case: **if ingredients cannot be judged one by one, judge the total amount first and then the proportions, from the photo, standard portions and what was written.**

## What will change

- The model gets that rule wherever amounts are judged: reading a photo, reading words, and sizing what was added to a meal.
- Sizing asks about the whole meal in one call instead of one food at a time. The model may redo amounts it judged earlier, never one the person set.
- An added product that is the same food as a row already there (a scanned yoghurt and a row "yoghurt") takes that row's place.
- After estimating from photos, added and scanned foods whose amount the person has not set are sized again, with everything else in view.

The model decides what cannot be judged one by one and which rows are the same food; the code has no lists of dishes and compares no words.

## How it is checked

Tests, typecheck, and a small paid run of the sizing call on benchmark photos (spend cap $0.20).

## Outcome

Built as planned. The rule is one shared instruction (`TOGETHER_RULE`) in the photo, words and sizing prompts; sizing is one call for all added foods; an added food can take a recognized row's place but never an added one's; and added foods are sized again after an estimate, which costs one more small call when a meal has both.

Measured on 2027-01-01 with benchmark photos of known weights ($0.29 in all, over the $0.20 cap, within the factor of two allowed):

- Two foods of a plate added by hand (24 plates): the median error per food was 26% asked together against 34% asked one at a time; the sum of the two was no better (26% against 25%). These plates are mostly not mixed bowls.
- An exact product took the vaguer row's place in three text-only cases of three, and an unrelated food replaced nothing.
- Reading a whole plate (80 plates): median error 18.3% with the rule against 18.1% without; where they differed, the old prompt was closer more often (22 plates against 13). A first wording of the rule pulled estimates 2% lower, and was tightened to apply only where a food cannot be judged on its own.

Not tried: a real bowl with two scanned barcodes, on a phone.

### Measured again on nutrients

Rasmus, 2027-01-01: a benchmark should score energy, macronutrients and micronutrients as far as the test data allows. The figures above scored grams only. The same 80 plates were run again through the app's whole chain (photo, foods, nutrients), one run per arm, $0.50. Error here is the summed absolute error over the summed truth. Energy, protein, fat and carbohydrate are compared with the dataset's weighed values; the other nutrients with a truth made by linking each true ingredient to the app's food database once and using its weighed grams. That linking alone is 16% off the dataset in energy and about 30% in fat and carbohydrate, so the micronutrient figures are rough.

- **Whole plates are worse with the rule in the photo prompt:** energy 28.1% without and 31.0% with, protein 41.1% and 48.4% (95% interval of the difference 3.4 to 12.1 points), mean over 26 nutrients 48.0% and 50.9%. Four nutrients clearly worse, none clearly better.
- **Two added foods, asked together or one at a time (44 plates):** no clear difference, mean over 26 nutrients 29.1% against 28.9%; salt and calcium were clearly better together. The advantage in grams above does not show in nutrients.
- The script and its saved answers are in `tools/model-bench/.cache/together/` (not committed).

### Why, and typed meals

- The model runs at temperature 0 and a rerun gave the same names and grams on all 80 plates. But it is fragile to any wording: the rule changed the foods or grams of 51 plates, and a sentence saying nothing about amounts, put in its place, changed 49. Total weight and mean energy per plate hardly moved. So the worse protein figure cannot be laid on what the rule says: the interval above covers which plates were drawn, not which wording happened to be tried. The neutral sentence was not scored on nutrients.
- Typed meals (the true ingredient names as words, no amounts, no photo, 80 meals): no clear difference (energy 80.9% without and 82.2% with, mean over 26 nutrients against linked truth 84.0% and 83.1%).

The rule was then taken out of the photo prompt (Rasmus).

### The mechanism, dish by dish

Rasmus, 2027-01-01, asked how better instructions can give worse macronutrients. The worst plates, looked at one by one, show nothing that follows from what the rule says: weights moved both ways (22 same-named items heavier, 23 lighter). What makes the nutrients jump comes after the weights:

- The same name and nearly the same weight can be linked to another database food when something else on the plate is worded differently: "pan-fried chicken breast" went from 23 to 33 g protein per 100 g when the salad beside it got a longer name.
- A dropped word can leave the database food for a model estimate ("steamed white fish fillet" and "steamed fish fillet").
- Two of the worst plates are failures to link in the benchmark run, counted as zero by the script.
- At least one plate's dataset truth lacks the chicken that is plainly in the photo.

So the measured difference is weak evidence against the rule itself.
