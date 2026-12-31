# #77 A bought product from a link gets the maker's values

Scope: project

Reported by Rasmus: a link to a restaurant's burger filled in a breakdown with the wrong bread, three ingredients left to pick by hand, and the other ingredients scaled up over their weight. The maker publishes the values, on another page than the linked one.

What changes:

1. A finished product whose page states no values: the maker's values page is found among the page's own links, the product's row is read from it and logged as given.
2. Otherwise every ingredient gets a food or an estimate. A failing estimate is asked again, and what still has none is left out of the item's weight instead of the rest being scaled up over it.
3. The ingredients of a bought product are never the person's own estimates, label foods or looser earlier choices.
4. The part of a link after `#` points out the product on a long page.
5. Each has a test with made-up figures.

Checked by the tests, and by one paid run against the reported page (spend cap 0.10 USD).

## Outcome

Done 2026-12-31, all five points.

- The reader gets the page's links and names the one to the maker's values; a second call reads the product's row from that page. One paid run on the reported link (0.003 USD of the 0.10 cap) gave the maker's weight and calories exactly.
- A failed or empty estimate is asked once more. What still has none is taken out of the item's weight, and picking a food for it adds it back. This changes all dishes, photographed ones too, not only bought products: the weight shown is now what is counted.
- Ingredients of a finished product are never the person's own foods or estimates, nor an earlier choice for a merely similar name. The suspected cause, a saved bread offered as the hamburger bun, was not confirmed on the phone's data.
- The `#` part of a link starts the reading at that element.

The values page is followed only for a link, not for screenshots, and only on the same site as the linked page. A page that draws its values with JavaScript still cannot be read.
