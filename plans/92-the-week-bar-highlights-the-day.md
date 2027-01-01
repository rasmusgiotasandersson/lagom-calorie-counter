# #92 The week's bar highlights the chosen day

Scope: project

## What this is about

Rasmus, 2027-01-01, on [#91](91-bars-for-earlier-days-too.md): the week's bar should always highlight what the chosen day contributes.

## What will change

In the week's bar, today's or an earlier day's, the chosen day's stretch of the fill keeps its full colour and the rest of the fill is faded. Nothing is faded for a day that adds nothing to the bar: nothing logged, or not complete in a finished week.

## How it is checked

Tests of the stretch's place, typecheck, the tests and the component rendered to a picture.

## Outcome

Built as planned: `barParts` gives the stretches to fade and `Bar` covers them half-way with the card colour. Tests and typecheck pass; rendered to a picture, not seen on a phone.
