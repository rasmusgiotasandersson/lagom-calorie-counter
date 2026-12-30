# #72 Nothing logged counts as zero calories by accident

Scope: project

## What this is about

Rasmus, 2026-12-30: a food that carries calories must never count as zero. Two ways it happens: renaming an item can link it to an Open Food Facts product that is then not stored with the meal, so it counts as nothing once the meal is opened again; and a food removed from the bundled database (50 USDA foods without an energy figure, 2026-11-29) leaves what used it pointing at nothing.

## What will change

Renaming stores the product. Products already missing are fetched again by their barcode, without anything to do by hand. Each retired food stands in as its Swedish equivalent, and the food import refuses to drop an id without one.

## How it will be checked

Tests of the repair and of the stand-ins; the repair tried on a copy of real data.

## Outcome

Built as planned. Tried on a copy of real data: a missing product is fetched again and a retired food resolves to its stand-in. The stand-ins are in `apps/mobile/src/data/retired-foods.json`; the foods.db file itself did not change. Items saved with no food at all (a row added by hand and left unnamed) still count as nothing.
