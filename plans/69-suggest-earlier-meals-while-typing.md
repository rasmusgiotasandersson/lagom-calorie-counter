# #69 Suggest earlier meals while typing

Scope: project

## What this is about

Rasmus, 2026-12-30: while an entry is typed, plain search could suggest earlier entries. It would save model calls, be quicker, and give the same result every time. The risk is suggestions that are unwanted and hard to get rid of.

## Proposal

Under the words field of a new meal, at most three earlier meals as rows: name or words, amounts and kcal. A tap puts that meal's items on the screen, editable, with no model call. Nothing is saved until Save.

Kept out of the way:

- A row never changes the text, takes the keyboard's Enter or moves the focus. Ignoring it costs nothing, so there is nothing to dismiss.
- The rows are below the field and its buttons, not a popup over them.
- Only for a new meal with words alone: no photos, no barcode, no items yet.
- Only from three typed characters, and only while every typed word starts a word in an earlier meal's words or name. "Kaffe och en bulle" shows nothing unless that was logged before, and words like "en till skorpa" go to the model as now.
- A tapped suggestion is undone with one tap, back to the typed words.

Which meals: identical ones (same foods and amounts) are one row. The closest match comes first (the whole text rather than a part of it), then the most often logged, then the latest. The amounts are those of the latest time, so a correction carries over.

The project leaves judgements of meaning to a model, not to string rules. This keeps to that: the search only fetches candidates, and the person judges by tapping or not.

## To settle when building

What a copied item records about where its amount came from, so that a copy is not counted as new evidence when the app learns from corrections or calibrates. It should match what an item the model copies from an earlier meal records, or improve on it.

## Needs deciding

Whether to build it as above (Rasmus).

## How it will be checked

Tests of the matching (what shows, what does not, order, one row per identical meal) and of the copy. On the phone: whether the rows help or get in the way.
