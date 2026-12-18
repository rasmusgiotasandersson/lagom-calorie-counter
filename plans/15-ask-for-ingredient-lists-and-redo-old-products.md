# Ask for the ingredient list, and complete earlier products again when one is found

Scope: project

Rasmus, 2026-12-18: foods should be filled in retroactively, and when a food is added without an ingredient list, the app should ask him to photograph it. Follows [#14](14-complete-products-from-ingredient-lists.md), which showed that the estimator given the name and the list together beats the name alone (52% of values within 25% against 42%).

## What will change

1. A product records how it was completed: from its name only, or from its list (`completedFrom`, a new column). A product with a list that was completed from the name only is completed again, replacing its earlier estimates; the label's own values never change.
2. Products logged before this existed are caught up: an Open Food Facts product without a stored list has it fetched once by its barcode (the week review and a meal's saving both run the completion); those with no list anywhere are marked as completed from the name, which ends the checking.
3. In the meal editor a product that has no list, and has not been completed from its name, shows a short explanation and a button to photograph the list. The photo is read by the label reader, the list is kept on the product and the product is completed from it when the meal is saved. Not answering is not an answer: the note is shown again each time the product is logged, until it has a list.

## How it will be checked

Unit tests: completing again replaces the estimates and leaves the label's values; marking; a photo that shows only the list adds it to the known product. Typecheck and the full suite. Published to `preview`, then tried on the phone.

## Open

Nothing about the model's accuracy is re-measured: the test of #14 covers it.

## Outcome

Built as planned. `Product.completedFrom` ('name' or 'list', new column `completed_from`, migration 16) records what an estimate was made from; `completeProducts` completes again a product that has a list and was made from the name, replacing the estimates and keeping the label's values, and marks a product completed earlier with no list as 'name' without asking the model. `withListsFromOff` fetches the list of earlier Open Food Facts products by barcode (30 per run). The meal editor asks for a photo of the list through the label reader that already existed; `productFromLabel` now keeps a list read from a photo that shows no table. The ask is repeated every time the product is logged until it has a list (Rasmus's call after the first version, which stopped asking once a meal was saved without one); meanwhile the product is completed from its name. Not measured on the phone yet; the model's accuracy is as tested in the plan of #14.
