# #86 Saved products and recipes: a page of their own

Scope: project

## What this is about

[#84](84-save-a-product-or-recipe-without-logging-it.md) let a product or recipe be saved without logging it, with no way to see, change or remove it afterwards. Rasmus, 2027-01-01: build the page instead, with everything in it, and keep the button on the meal screen too.

## What will change

A page, My products and recipes, reached from Today: every product and recipe, one row per name, with a search field. From it one can add (the meal screen, where Save only stores), change and delete.

- A change to what something holds, when meals were already logged with it, asks whether those are to stay as they were or be counted anew (Rasmus: ask).
- Kept as they were: the change is stored as a new version, and wherever an earlier meal is offered or read back for reuse, the old version is swapped for the new.
- Delete hides it from the list, search and offers. Meals already logged are unchanged.

## How it is checked

Tests with made-up figures of the versions, the swapping and deleting; typecheck and the tests.

## Outcome

Done 2027-01-01. Rasmus chose everything in the list, asking about past meals, and keeping the button. Deleting and versions use the tables' existing `deleted_at` and one new setting, so there is no schema change. Several foods saved together got a delete-only row, so that nothing saved is without a way out. Known edges: an old meal holding a replaced or deleted product shows it without its product line in the editor; fibre and other nutrients cannot be typed on the page. Tested with made-up figures against the real database code; the screens were not looked at on a phone. Translation review $0.027.
