# #40 A recipe is read however it is given

Scope: project

Asked for by Rasmus on 2026-12-22: a recipe can as well be pasted as text or shown in a screenshot as linked, and today only a link makes the app read it as a recipe. Rasmus offered, as an idea to test critically, classifying each picture and the text with yes/no questions (ingredient list, product name, barcode, amount eaten, and so on).

## What will change

The call that already reads the photos and words also says whether they hold a recipe to cook from: which pictures, whether the words do, and what the words say besides it. Only then is the recipe reader run, and the meal estimated with the recipe. A meal without a recipe costs no extra call. A link works as before.

Of the idea, only answers that steer something are asked for. Nutrition values, a label and a barcode already have their own paths; a separate classification step would add a call to every meal.

## How it will be checked

Tests of the flow, and a paid run: pasted and screenshot recipes must be found, meals, nutrition tables and packages must not, and plates' weights must not move from the added question (cap $0.10).

## Outcome

Built 2026-12-22 as planned. Not yet tried on a screen.

- The reading call answers `recipe` (pictures, in the words, eaten); the reader and a second reading follow only when there is one. Rasmus's idea of classifying each picture and the text was narrowed to those three answers: the rest (nutrition table, label, barcode, amount) already has its own path.
- The first version asked for the words besides the recipe and got the whole recipe back; asking what was eaten works.
- An amount said as a share ("a quarter", "three of the twelve") came out wrong, since the reading only had the dish's title. Words-only estimates now get the whole recipe's weight and servings. A photo does not: with the number, plates were judged far heavier (180 g read as 330 g). "Halva portionen" was still read as half the recipe for some dishes (köttfärssås, not kycklinggryta); saying in the prompt that a portion is one serving, never the whole, gave 24 of 24 across three dishes and eight phrasings (2026-12-22, same day). That round cost about $0.07 against a stated cap of $0.03, over the factor of two the project allows.
- Paid tests, about $0.13 against a cap of $0.10: recipes found every time (pasted, typed in a sentence, screenshot alone, screenshot before and after a plate), nothing found in meals, tables, ingredient lists, a product page or 19 plates.
- The criterion that plate weights must not move was not met: 6 of 19 plates changed, total weight down 4%, error against true weights no worse (median 22% against 27%, small sample). Any change to the prompt can do this; a separate call would avoid it at the price of a second call per meal.
