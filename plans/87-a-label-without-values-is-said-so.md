# #87 A label that gave no values is said so

Scope: project

## What this is about

Reported: several photos of a package's label were given, and the review screen still said the product was not found and asked for a photo of its label. The label had been read: it held an ingredient list and no nutrition values, and the values were estimated from that list. A label read that fails is also passed over without a word.

## What will change

The suggestion says of a package whose label was read without values, or could not be read, which of these happened, and the notice under the item says it instead of asking for a photo: estimated from the ingredient list; no values could be read; the label could not be read.

## How it is checked

Tests of the three outcomes with made-up labels, typecheck and the tests.

## Outcome

Built as planned: `SuggestedItem.labelGap` carries the reason to the review screen. Tests and typecheck pass; the translation review cost under one US cent. Not tried on a phone. Not covered: a package whose photos the first reading did not take for a label is still asked for one.
