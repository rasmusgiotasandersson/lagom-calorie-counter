# #56 Every bread carries its kind, and foods have everyday names

Scope: project

## What this is

Rasmus, 2026-12-27: bread should be classified as crisp or soft and then white or coarse, matching should never cross those classes, and every bread in the database should have its class recorded. Rasmus also proposed synonyms from a cheap model so that search is less brittle, and said to build the two together. A third split, flat bread or loaf, was proposed by Claude, since polarbröd and a toast loaf are both soft and can both be white.

## What will change

- One pass of a model over the database, its answers kept in a committed file: the bread class of each bread, and the everyday names of each Livsmedelsverket food ("rostbröd" for the white sliced loaf). The names are searched like the food's own, and never link by themselves.
- The meal's reading says each bread's class. Code, not the prompt, refuses a usual item or a database food of another class. An unsaid part never counts against.
- A product or saved dish has no class in the database: it is asked for when first needed and remembered.

## How it is checked

Tests; the classes of the Swedish breads read through; the hard set of names from the linking comparison, before and after; the rostmacka and crispbread cases through the real chain. Spend cap $1.50 for the pass over the database, $0.15 for the checks.

## Outcome

Done on 2026-12-27.

- All 8,182 foods asked about ($0.63): 224 breads have a kind, and 357 Livsmedelsverket foods have everyday names. Read through by eye, not judged: the breads are mostly right (a graham scone came out as white). Some names are wrong ("macka" on a filled baguette, "cornflakes" on puffed rice); a name only puts a food on the list the linking model picks from.
- The USDA source files are no longer on the computer, so the tags were written into the existing `foods.db` (`apply-tags.ts`) rather than by a full rebuild.
- The 164 hard names, one run before and one after: 35 links differ. "rostbröd", "rostat bröd" and "vitt formbröd" now give the white formfranska loaf instead of a wheat toast of another source. The English names, which got no everyday names, differ too, so much of the difference is the linking model varying between runs; no blind judging was done, so there is no score.
- Real chain with made-up habits: a rostmacka no longer takes polarbröd or Falu rågrut, a polarkaka still takes polarbröd, and the screenshot crop is not read as the crispbread. The first version lost the polarkaka, because white or coarse was judged differently in two calls; it now counts only when said or plainly seen.
- Not solved: a photo **with** words, where the list goes with the photo, still gave the crispbread (3 of 3). The kind of bread is then said by the same reading the list has already swayed, so the guard sees nothing wrong.
- "ett knäckebröd med ost" does not take the usual Falu rågrut, as before this change.
- Checks cost about $0.09.
