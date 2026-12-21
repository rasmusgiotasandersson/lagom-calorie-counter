# Screenshots of nutrition tables and ingredient lists, several at once

Scope: project

Rasmus, 2026-12-21: screenshots of an ingredient list and a nutrition table should both be used for the estimate, and several pictures should be picked at once in the image picker.

## What will change

- Choosing from the library on Today takes several pictures (it took one; only the compose screen took several).
- A screenshot is sent to the model in the larger size. A tall phone screenshot shrunk to the plate photo's 640 pixels is under 300 pixels wide, too little for a table. Told apart by its shape (at least 1.9 times as long as wide; a camera photo is 4:3 or 16:9).
- The ingredient list shown beside a table is kept with the product: the table's values stand, and the list feeds the estimate of what the table leaves out, as for packaged goods.

## How it is checked

Tests, and a paid run (cap $0.05) with two screenshots, a table and an ingredient list, at phone screenshot size.

The web search of the same request is tested in [#29](29-log-stated-nutrition-values.md) and waits on Rasmus's choice.
