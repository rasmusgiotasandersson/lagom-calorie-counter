# #40 A recipe is read however it is given

Scope: project

Asked for by Rasmus on 2026-12-22: a recipe can as well be pasted as text or shown in a screenshot as linked, and today only a link makes the app read it as a recipe. Rasmus offered, as an idea to test critically, classifying each picture and the text with yes/no questions (ingredient list, product name, barcode, amount eaten, and so on).

## What will change

The call that already reads the photos and words also says whether they hold a recipe to cook from: which pictures, whether the words do, and what the words say besides it. Only then is the recipe reader run, and the meal estimated with the recipe. A meal without a recipe costs no extra call. A link works as before.

Of the idea, only answers that steer something are asked for. Nutrition values, a label and a barcode already have their own paths; a separate classification step would add a call to every meal.

## How it will be checked

Tests of the flow, and a paid run: pasted and screenshot recipes must be found, meals, nutrition tables and packages must not, and plates' weights must not move from the added question (cap $0.10).

## Outcome
