# #69 Suggest earlier meals while typing

Scope: project

## What this is about

Rasmus, 2026-12-30: while an entry is typed, plain search could suggest earlier entries. It would save model calls, be quicker, and give the same result every time. The risk is suggestions that are unwanted and hard to get rid of.

## Proposal

Under the words field of a new meal, every recent meal that matches as rows: name or words, amounts and kcal. A tap puts that meal's items on the screen, editable, with no model call. Nothing is saved until Save.

Kept out of the way:

- A row never changes the text, takes the keyboard's Enter or moves the focus. Ignoring it costs nothing, so there is nothing to dismiss.
- The rows are below the field and its buttons, not a popup over them.
- Only for a new meal with words alone: no photos, no barcode, no items yet.
- Only from three typed characters. Every typed word has to be found, also as part of a word, in the meal's words, its name or the name of any food in it: "peppark" shows every recent meal with pepparkaka in it, and so does "kaka" (Rasmus, 2026-12-30). When a typed word is found nowhere, as in most sentences like "en till skorpa", nothing shows and the words go to the model as now.
- A tapped suggestion is undone with one tap, back to the typed words.

Which meals: those of the last 60 days, the window the app already uses for what is usual, newest first. Identical ones (same foods and amounts) are one row. A row is a whole meal and names all its foods, so a tap on a dinner that ended with a pepparkaka copies the dinner.

The project leaves judgements of meaning to a model, not to string rules. This keeps to that: the search only fetches candidates, and the person judges by tapping or not.

## How it will be checked

Tests of the matching (what shows, what does not, order, one row per identical meal) and of the copy. On the phone: whether the rows help or get in the way.

## Outcome

Built as proposed on 2026-12-30, with Rasmus's change to the matching: features/past-meals.ts, `usePastMeals`, `PastMealRows`, and `MealScreen`. A copied item keeps what the model had suggested for it, and the new meal has no model, so the calibration still knows where the amount came from and nothing is learnt twice. The copy is taken from the latest of identical meals. Undo is a button that stays until something is changed. No new interface strings. Typecheck, tests and lint pass; not yet seen on a screen.
