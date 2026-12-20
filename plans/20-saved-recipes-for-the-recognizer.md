# The dishes the user has saved, offered to the recognizer

Scope: project

Rasmus, 2026-12-20: a photo of julmustfrallor he had logged against a recipe before was first read as Polarbröd; after he added the words "Julmustfralla med bregott" and estimated again, the item linked to a plain bread food (an ostfralla, 274 kcal per 100 g), not to his own recipe. Found: the recognizer only sees recipes in the user's recent meals (a week, and only with words) or items logged in at least two meals in 60 days (`usual`); and the lookup of a saved recipe by name (`ownRecipe`) is exact, so "julmustfralla" does not find "Julmustfrallor". Deciding that two names are the same dish is a judgement of meaning, which the project hands to a model.

## What will change

- **Data**: `recentRecipes(limit)` lists the user's saved recipes, newest first by when they were last saved.
- **Core**: `Earlier` gets `saved`, the dishes the user has made before, built from those recipes: one entry per distinct name (the newest version), not already among the recent meals or the usual items, at most 40. Each is an `EarlierItem` (a meal item pointing at its recipe, amount the recipe's total weight) numbered R1, R2 and so on after the usual items (`earlierLabels`, `earlierItems`), so the existing machinery for "this is a repeat of that earlier item" copies the recipe as a new recipe of its own, with the model's amount.
- **Prompt**: a list "Dishes the person has made before" with the recipe's name and weight. The model is told that when the words or the photo show one of them, whatever differences of plural, spelling or capital letters, it is that dish: its name as listed, `repeats` set to its label, and the weight judged as for any food. Photos and words alike, since it is the same dish either way.
- **App**: `loadEarlier` reads the saved recipes and builds `saved`.
- `spec.md` and `architecture.md` updated. No new interface strings.

## How it is checked

- Tests: labels and order with `saved`; the prompt text; `savedOf` (one per name, newest wins, excludes what is already listed, cap, ignores deleted); a suggestion where the model repeats R1 and gets a copy of the recipe with the model's amount.
- Typecheck, all tests.
- One paid check with the real model (cap $0.01): the words "julmustfralla med bregott" with a saved "Julmustfrallor" in the list.

## Open

- A recipe only reaches the model by its name; two recipes with the same name are one dish (the newest version).

## Outcome

Built as planned. `recentRecipes(100)` feeds `savedOf` (one dish per name, newest wins, at most 40), whose entries are numbered R1, R2 … and offered to the recognizer with and without words; a repeat of one copies the recipe as a new recipe with the model's amount. One deviation: a dish that is also in a recent meal is still offered as saved, because for a photo alone the recent meals are dropped. Checked with the real model (about $0.002, cap $0.01): "julmustfralla med bregott" against a saved "Julmustfrallor" gave the recipe copy plus Bregott. A more generic phrase, "en fralla med smör", also picked the only saved bun recipe; accepted, since the person can change it with "Byt".
