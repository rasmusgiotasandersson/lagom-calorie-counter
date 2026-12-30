# #76 A saved dish is not taken for a part of it

Scope: project

## What this is

Reported 2026-12-30: a photo of chicken drumsticks, roasted sweet potato and carrot, ham and small sausages, described in words, got a row "högrev, sötpotatis och morötter" with the recipe of an earlier beef stew (beef, peanut butter, cream). There was no beef on the plate. The call that matches what is seen to what the person has had ([#55](55-a-photo-shows-what-kind-of-food-it-is.md)) is given names only.

## What will change

The match has to know what a dish holds, and a dish with a main ingredient that is neither seen nor written about is not on the plate.

## How it is checked

The thumbnail from the report's screenshot and its words through the app's own reading and matching, with a made-up history holding the stew, before and after; and cases where a saved dish should still be matched (spend cap $0.10).

## Outcome

Done on 2026-12-30: a rule in the matching call's instructions, that one thing from a dish is not the dish, and that several whole dishes on one plate are each matched (Rasmus: leftovers can be several dishes). The recipe's contents are not given to the matcher; the names were enough.

Tested with the app's model on the thumbnail from the screenshot, the reported words and a made-up history holding the stew. Before: the sweet potato was taken for the stew 6 of 6 times, after: 0 of 4. Of 15 made-up cases, the old instructions got 6 of the first 12 wrong (a part taken for a dish); the final ones got all 15 right, including two and three saved dishes on one plate. The wording matters: a shorter one with another example brought the fault back. Spend about $0.11 (cap $0.10).

Words without a photo, which read saved dishes through other instructions, were tested afterwards the same day: six cases with the stew in the history, the reported words among them, three times each, all right, with no change needed (about $0.03).
