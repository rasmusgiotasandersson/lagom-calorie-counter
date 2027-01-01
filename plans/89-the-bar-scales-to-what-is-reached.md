# #89 The bar's scale follows what is reached

Scope: project

## What this is about

Rasmus, 2027-01-01, on [#85](85-the-bar-shows-the-energy-need.md): the bar should reach only to the target until one goes over it, then to the energy need if that is higher, and past that rescale to show the whole intake. The bar keeps its width in the app throughout.

## What will change

The scale of both bars: up to the target, the bar ends at the target; over it, at the larger of need and eaten. A need above the scale's end has no line.

## How it is checked

Tests of the three scales, typecheck and the tests, and the component rendered to a picture.

## Outcome

Built as asked in `barParts`. Tests and typecheck pass; the component was rendered to a picture. Not seen on a phone.
