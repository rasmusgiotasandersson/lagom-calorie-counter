# #101 What the food is served in is judged before the amounts

Scope: project

## What this is about

Rasmus, 2027-01-01: a photo of a small bowl or side plate consistently gives far too much, about what would be right had it been a standard one, and a hand or another clue to the scale in the picture seems to count for little. He believes in the "vessel first" form tried in [#100](100-the-total-is-judged-before-the-shares.md) and wants it built, and judged after a trial period.

## What will change

Where a photo is read, and where added foods are sized from one, the model first says what shows the scale (a hand, cutlery), what the food is in, how large that is and how full, and only then gives amounts. It is part of the answer's form, for every photo, with no list of dishes or sizes in the code.

## How it is checked

On the bowls of #100 and on the 80 benchmark plates: weight, energy and nutrients, against today's answers, so that a small bowl gains without ordinary plates losing. The correction for the model's bias in grams is measured again, since it belongs to the old form. Then a trial on the phone. Spend cap $0.40.

## Outcome

Built, and on trial on the phone. For a photo, the model first measures what the food is in; for a bowl or a glass the app works out the weight from that and meets the model's own grams halfway. On a plate the model's grams stand.

**How it got this form.** The step alone, with the model still giving the grams, changed little. Working the weight out from the measures did better on bowls and much worse on flat plates (48% off against 22%), so it is used only where sides hold the food in. Weighing the two estimates together did better than either alone on known foods, and kept mistaken measures (a large mixing bowl with a little in it) from doing as much harm.

**Measured.** Error is the summed absolute error over the summed truth, today's answers against the finished form, after the model's gram factor of 1.12, which did not need changing:

| | Bowls, photo alone | Bowls, known foods | 80 plates |
|---|---|---|---|
| Weight | 36.8% → 28.5% | 27.9% → 22.1% | 22.2% → 23.3% |
| Weight, small bowls only | 80% → 64% | 185% → 78% | |
| Energy | 45.5% → 41.9% | 27.5% → 20.8% | 30.4% → 30.1% |
| Protein | 60.7% → 66.7% | 27.8% → 26.0% | 42.2% → 46.8% |
| Fat | 78.9% → 81.8% | 31.0% → 26.5% | 38.5% → 37.3% |
| Carbohydrate | 44.7% → 38.4% | 29.2% → 20.9% | 48.6% → 40.1% |
| Mean of 26 nutrients | 74.2% → 78.0% | 37.7% → 34.1% | 48.7% → 49.5% |
| The heavier meal got the higher answer | 55% → 68% | 52% → 77% | 89% → 88% |
| Different totals given | 24 → 34 | 19 → 32 | 39 → 47 |

The bowls are 37 pictures of ten bowls; the small ones are 4 pictures of three. The last two rows are about round numbers: pairs of pictures where one meal weighs over 10% more than the other.

**What to hold against it:**

- It is a gain on average, not in every picture: closer in 21 and further off in 16 (photo alone), closer in 20 and further off in 17 (known foods).
- With the photo alone nutrients became worse, though weight and energy became better. About half of that is that the model named some foods differently (yoghurt for cottage cheese), the rest that a wrongly named food now weighs more.
- The way of combining the two estimates, and the 0.75 for a bowl's shape, were chosen on these same bowls, so the gain is likely somewhat smaller on others.
- The plates were measured before a last rewording (fullness counts only what is eaten, so that "I ate half" is not undone). With the final words the spend cap allowed 33 of the 80: weight 25.7% off, against 22.0% today and 26.1% with the earlier words on the same 33.
- **Whether a hand in the picture helps is not known.** No picture in the dataset has one, and its bowls are of much the same size: the model said 10 or 12 cm for nearly all. What it sees well is how full a bowl is.

**What the trial should tell:** whether small bowls and side plates still come out too large, and whether a hand or cutlery in the picture changes the answer. A side plate is flat, so there the step can only make the model's own grams better, not correct them afterwards. A few meals in small bowls, weighed, would settle more than the dataset can.

Spent: $0.80 against a cap of $0.40, which is the most the project's rule allows. The pictures, answers and scripts are in `tools/model-bench/.cache/bowls/` (not committed).
