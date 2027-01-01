# #100 The total of a mixed bowl is judged before its shares

Scope: project

## What this is about

Rasmus, 2027-01-01, on the results below: take the rule from [#96](96-amounts-judged-together.md) out, and test the total first. The rule told the model to judge foods that hide each other together, the total first and then the shares. On bowls where one food hides another (ten bowls from the Nutrition5k dataset, weighed by ingredient, 37 pictures from above and from the side) it did not help: reading the photo alone, the total was 35.1% off without it and 35.8% with it; with the foods known, as after scanning, 28.4% without and 34.6% with. The answers look like a usual portion for each food, with or without the rule.

## What will change

- The rule goes from the prompts that size added foods and read words.
- Tested before anything is built: the same principle as structure instead of advice. The model must answer with the total first and each food's share after it, and the app works out the grams. It is built only if it does better on the bowls and no worse on ordinary plates.

## How it is checked

The same 37 pictures, against the answers without the rule: total, the hidden food, energy and 25 nutrients. Then the 80 benchmark plates. Tests and typecheck for what changes in the app.
