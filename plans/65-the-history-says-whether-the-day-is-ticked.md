# #65 Today is not shaded in the calorie history until tapped

Scope: project

## What this is

Rasmus, 2026-12-29: today had a dark background in the calorie history also when marked complete. It was the shade of the selected day, and today is selected when the screen opens; on the dark theme it looks like a status.

## What will change

A day is shaded only once it has been tapped. The text above the chart still describes today until then.

## How it is checked

Tests, typecheck.

## Outcome

Done on 2026-12-29 as above. Not looked at on a device. First taken for the legend's "Inte markerad som klar", which Rasmus said was a misunderstanding.

Revised the same day, on Rasmus's feedback: a changed background is a strange way to mark a selection, and it had not been clear that a day could be picked at all, nor where today was. The tapped bar is now lighter instead, a line says a bar can be tapped, and the right end of the axis says "Idag".
