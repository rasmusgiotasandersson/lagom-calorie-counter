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
