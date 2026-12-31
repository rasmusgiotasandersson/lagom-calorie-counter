# #78 Search the web for a bought product's values

Scope: project

A restaurant or shop product that is neither among the person's own nor surely in Open Food Facts, or a linked one whose values are not found, is searched for on the web, and the maker's values are logged when the search shows them.

First a test (spend cap 0.20 USD): other chains than the one tried, shop products, and products that do not exist. It is built if nothing that does not exist gets values, and the values given for real products are the ones their source shows.

Then: searched once per product, which is saved as the person's own; nothing found leaves the app estimating as before. Ordinary food is never searched for. The product's name goes to a new outside service, the search engine behind OpenRouter.

## Outcome

Built 2026-12-31. The test passed (0.09 USD of the 0.20 cap): through the app's own code none of 8 made-up products got values, and the 5 of 10 real ones that did match their maker's page. A first trial had shown three traps, now closed: a restaurant's site in another country, values per 100 g taken as per portion, and a calorie database taken for the maker.

Not done: McDonald's and Burger King values are not found, and one real Max product was turned down, most likely because its figure was not in the text the search returned. The app then estimates as before. Not tried on the phone.
