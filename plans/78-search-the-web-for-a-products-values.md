# #78 Search the web for a bought product's values

Scope: project

A restaurant or shop product that is neither among the person's own nor surely in Open Food Facts, or a linked one whose values are not found, is searched for on the web, and the maker's values are logged when the search shows them.

First a test (spend cap 0.20 USD): other chains than the one tried, shop products, and products that do not exist. It is built if nothing that does not exist gets values, and the values given for real products are the ones their source shows.

Then: searched once per product, which is saved as the person's own; nothing found leaves the app estimating as before. Ordinary food is never searched for. The product's name goes to a new outside service, the search engine behind OpenRouter.
