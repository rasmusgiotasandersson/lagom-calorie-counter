# Log the nutrition values the user gives

Scope: project

Rasmus, 2026-12-21: logging a McDonald's Big Arch did not work by link, by pasted text or otherwise.

## What is wrong

- Words are read for names and amounts only; calories and macros written or pasted there are thrown away.
- The recipe link cannot read McDonald's numbers: the page adds them with JavaScript, which a plain fetch does not run.
- The photographed-label path needs a weight, and McDonald's states values per burger only.

## What will change

The model that reads words and photos also reports nutrition values the person gave for an item (per piece, for the whole amount, or per 100 g). Code turns them into a product of the person's own, so the meal shows exactly those values and the product is found again by name. When no weight is given, the model's estimate of the weight stands in; the calories do not depend on it. Values not given are filled in by the existing completion of products.

## How it is checked

Core and provider tests; a paid run against the real model (cap $0.05) with the pasted McDonald's table, a screenshot of it, and ordinary words and photo to see nothing else changes.
