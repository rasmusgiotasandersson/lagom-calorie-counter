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

## Outcome

Built on 2026-12-21 as planned. Paid run with two screenshots, a table and an ingredient list ($0.0057, cap $0.05): the plate path and the recipe path both gave the exact values and the list, 2 of 2 each. The list feeds the vitamin and mineral estimate rather than a gram-by-gram breakdown, which tested worse on 2026-12-18 (spec: Nutrition data). Not tried on the phone, the picker included.

On the web search: Firecrawl found 1 of 3 (Whopper), neither McDonald's burger, at $0.055-0.068 and 7-24 s a search ($0.19, cap $0.30). Exa the same day: 2 of 5, about $0.008 each, both matching the chain's page.
