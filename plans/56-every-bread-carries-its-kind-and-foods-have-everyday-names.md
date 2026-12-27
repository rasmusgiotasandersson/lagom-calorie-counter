# #56 Every bread carries its kind, and foods have everyday names

Scope: project

## What this is

Rasmus, 2026-12-27: bread should be classified as crisp or soft and then white or coarse, matching should never cross those classes, and every bread in the database should have its class recorded. Rasmus also proposed synonyms from a cheap model so that search is less brittle, and said to build the two together. A third split, flat bread or loaf, was proposed by Claude, since polarbröd and a toast loaf are both soft and can both be white.

## What will change

- One pass of a model over the database, its answers kept in a committed file: the bread class of each bread, and the everyday names of each Livsmedelsverket food ("rostbröd" for the white sliced loaf). The names are searched like the food's own, and never link by themselves.
- The meal's reading says each bread's class. Code, not the prompt, refuses a usual item or a database food of another class. An unsaid part never counts against.
- A product or saved dish has no class in the database: it is asked for when first needed and remembered.

## How it is checked

Tests; the classes of the Swedish breads read through; the hard set of names from the linking comparison, before and after; the rostmacka and crispbread cases through the real chain. Spend cap $1.50 for the pass over the database, $0.15 for the checks.
