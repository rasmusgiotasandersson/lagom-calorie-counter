# #74 Rows with no name and no food are not saved

Scope: project

## What this is about

Rasmus, 2026-12-30: stop saving rows that have no food. A row added by hand and never filled in is saved under a placeholder name and counts as nothing.

## What will change

Saving a meal leaves out rows that have neither a name nor a food, and Save is off when nothing else is there. A row with a name but no food (naming it failed, for instance offline) is kept, since dropping it would lose what the person wrote.

## How it will be checked

A test of what a saved meal holds, the test suite and the typecheck.

## Outcome

Built as planned. Rows already saved are left as they are.
