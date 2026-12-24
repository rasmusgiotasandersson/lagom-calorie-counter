# A meal has a name and an amount of its own

Scope: project

Asked by Rasmus (in chat): step and edit the amount of a whole logged meal, not only each item, and call it what it is ("skinkmacka", or "vörtbröd med julskinka, bregott och senap") instead of listing the items.

## What changes

- The recognition answer carries a short name for the meal, judged by the model in the same call. It is kept with the meal, can be edited, and is what Today lists.
- A meal of two or more items has its own count (½, 1, 2 …) and total weight; changing either scales every item by the same factor. The count is saved with the meal; each item keeps its own unit.

Meals already saved have no name and count as 1.

## Checked by

Unit tests of the editor, parser and storage, and a live trial of the names with a stated spend cap.
