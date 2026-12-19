# A recipe from a pasted URL, or from screenshots

Scope: project

Rasmus, 2026-12-19: paste the URL of a recipe page when logging a plate of food made from it, so the dish is broken down from that recipe, not from the model's guess at a typical version. "Killer feature."

Decided with Rasmus on 2026-12-19:

- A pasted URL is the only way in (no share-sheet target, so no native change and it ships as a preview update).
- When the page cannot be fetched or has no readable recipe, screenshots of the recipe are the primary fallback; the model's own breakdown is the last.
- The recipe's servings are the unit. What one serving weighs comes from the recipe; the photo's gram estimate, divided by it, is how many servings were eaten.

## What will change

- **Reading the page** (core, pure): from the fetched HTML, take the schema.org `Recipe` data embedded in the page (JSON-LD: name, yield, ingredient lines, a few steps) where there is one, else the page's visible text, cut to a size a model call can take. Code only fetches and cuts; what the page says is for the model to read.
- **A recipe reader** (a new port, `RecipeReader`, implemented by the OpenRouter adapter): one model call that reads the page text, or the screenshots, and returns the recipe's title in the user's language, how many servings it makes (none when not stated) and the ingredients for the whole recipe, in grams, in the state they have in the finished dish (the convention the dish breakdown already follows, so cooking loss and absorbed water do not distort the nutrients). It says when there is no recipe to read.
- **Using it** (core `suggest-meal`): the recognizer is told the dish is made from that recipe and to list it as one composite item named exactly by the recipe's title. The item with that name takes the recipe's ingredients instead of a model breakdown (so no decomposition call), linked to foods as any breakdown is, and saved as a recipe the user can edit. Its amount is the photo's grams as usual (or, with no photo and no words, one serving). With a serving count, one step of the amount is one serving (`unit` portion, the recipe's weight over its servings), so the editor shows how many servings the photo's estimate makes. Without a serving count the dish is the whole recipe and the unit is the plate as estimated, as today.
- **The screen** (mobile): the compose screen gets a field for the recipe's link beside the words. When the page cannot be read, it says so and offers screenshots of the recipe (from the library, several), which are read in the same call. A recipe read stays with the meal's source, so Update after a changed text does not fetch it again.
- A new kind of model call, `recipe`, in the usage ledger; strings translated and reviewed; `spec.md` and `architecture.md` updated.

## How it is checked

- Core tests: finding the recipe in a page (JSON-LD plain, in a graph, as a list; no data; a page that is only text), a suggestion where the recipe's dish takes its ingredients and servings unit and makes no breakdown call, one where no item has the title (falls back to a breakdown), no serving count.
- Provider tests: the prompt and the parse of the reader's answer.
- Mobile tests: the fetch and its failures (offline, not HTML, no recipe) lead to the screenshot offer.
- Typecheck, all tests, translations reviewed.
- One paid check against the real model on a few real recipe pages and screenshots, with a spend cap stated before the run and the spend reported after.

## Open

- A saved meal does not keep the recipe reading: Update on a saved meal (after the 48 hours, or later) asks for a breakdown afresh, which finds the user's saved version of the dish by its title (the title is the recipe's), so the saved recipe is still used.
