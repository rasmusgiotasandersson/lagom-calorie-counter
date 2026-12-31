# #80 A branded product is never replaced by a habit

Scope: project

Reported: a chain's product named in the words, with a photo, got a usual dish of the same kind of food, so the product was neither looked up nor searched for. The step that matches what a photo shows with what the person usually has picked the usual dish even when given the product's brand and full name, and its pick went before the package.

What changes: a food read as a product with a brand keeps its own reading. The person's own products are looked in first anyway, so the same product logged before is still found.

## Outcome

Both done 2026-12-31. A food with a brand keeps its reading. Trying the whole path then showed a fault in [#78](78-search-the-web-for-a-products-values.md): the values found were thrown away whenever the model wrote the page's address with https and the search result with http, about every other time. Addresses are now compared without that and `www`. That fault also explains part of the misses counted in #78's test.
