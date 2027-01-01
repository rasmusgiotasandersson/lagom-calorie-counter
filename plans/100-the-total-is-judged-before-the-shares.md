# #100 The total of a mixed bowl is judged before its shares

Scope: project

## What this is about

Rasmus, 2027-01-01, on the results below: take the rule from [#96](96-amounts-judged-together.md) out, and test the total first. The rule told the model to judge foods that hide each other together, the total first and then the shares. On bowls where one food hides another (ten bowls from the Nutrition5k dataset, weighed by ingredient, 37 pictures from above and from the side) it did not help: reading the photo alone, the total was 35.1% off without it and 35.9% with it; with the foods known, as after scanning, 27.9% without and 32.3% with. The answers look like a usual portion for each food, with or without the rule.

## What will change

- The rule goes from the prompts that size added foods and read words.
- Tested before anything is built: the same principle as structure instead of advice. The model must answer with the total first and each food's share after it, and the app works out the grams. It is built only if it does better on the bowls and no worse on ordinary plates.

## How it is checked

The same 37 pictures, against the answers without the rule: total, the hidden food, energy and 25 nutrients. Then the 80 benchmark plates. Tests and typecheck for what changes in the app.

## Outcome

The rule is out of the sizing and words prompts, and so out of the app (it left the photo prompt in #96). The new form of answer is not built. Spent: $0.12 on the rule, $0.06 on the new form.

Two forms were tried on the foods' known names, both without the rule: **total** (the weight of all the food first, then each food's share in percent) and **vessel** (the same, after saying what the food is in, how much that holds and how full it is). Error is the summed absolute error over the summed truth, 37 pictures:

| | No rule | Rule | Total first | Vessel first |
|---|---|---|---|---|
| Total weight | 27.9% | 32.3% | 24.1% | 25.4% |
| The hidden food | 37.4% | 45.4% | 34.6% | 34.4% |
| Energy | 27.5% | 32.9% | 25.8% | 28.2% |
| Mean of 25 nutrients | 35.4% | 40.1% | 31.5% | 35.0% |

The model's grams are multiplied by 1.12, the correction for the model the app uses. The first version of this page used the fallback model's 1.19 by mistake; the figures were corrected on 2027-01-01, and the decision stands.

- **The gain is not where it was wanted.** Most of it comes from the three smallest bowls (4 pictures, two of the bowls overexposed), which were guessed at up to four times their weight. On the other 33 pictures the total is 20.9% off today, 18.8% with total first and 22.0% with vessel first. Picture by picture, total first was closer in 21 and further off in 15, vessel first closer in 16 and further off in 21.
- **Total first is still a usual portion:** it gave only four different totals for 37 pictures. Vessel first does follow the picture better (correlation with the true weight 0.56, against 0.17 today), but its protein was worse (37.5% against 27.8%), and the intervals for its differences all include zero.
- In some pictures a listed food got no amount (0 g in the tables above).
- Since neither form was clearly better on bowls, the ordinary plates were not run.

What would settle vessel first: more bowls, above all with cereal and muesli, photographed by phone and weighed by ingredient. The pictures, answers and scripts are in `tools/model-bench/.cache/bowls/` (not committed).
