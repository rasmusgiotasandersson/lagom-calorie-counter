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
