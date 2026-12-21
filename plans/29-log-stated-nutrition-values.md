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

## Outcome

Built on 2026-12-21 as planned. A first paid run showed that "two of these" with a pasted table was read as a total for both, so the prompt now says product pages and menus give values per piece. Second run: pasted text (one and two burgers), typed values, a sign's value for a lunch and a screenshot all read right; a meal without values returned none. Spend $0.0104 (cap $0.05), no plate photo run. Not tried on the phone. Pieces' weights are the model's guess when none is given (260-350 g for a Big Arch).

Where the 246 g of Rasmus's hamburger came from is not known: no such number is in the code or the food database. A likely source is an earlier logged or saved hamburger offered back to the model, which only his data would show.

Added the same day, after Rasmus said what had been tried (the link, screenshots of the page and photos, all in vain). The recipe reader answered "no recipe" to a screenshot of a nutrition table (3 of 3), and a link read well but its amount was then taken from the photo. The reader now accepts a finished product, with its values when shown, and such a product is one whole serving. Paid run, $0.0046: link read as ready-made at 396 g, screenshot gave the exact values, a home recipe was unchanged. The 246 g is most likely the model's usual 220 g for a hamburger times the photo correction of 1.12; not confirmed against Rasmus's data. Open Food Facts has Big Arch only as a US entry without nutrients, which is why search finds nothing. The correction still applies to restaurant food judged from a photo alone.
