# #97 The same name is the same food every time

Scope: project

## What this is about

Found while measuring [#96](96-amounts-judged-together.md): "pan-fried chicken breast" was linked to a food with 23 g protein per 100 g on one occasion and 33 g on another, because something else on the plate had another name. All names of a meal are linked in one model call, so the company a name is in can change its food. The app remembers foods the person chose and the model's own estimates, but not the model's ordinary links to the database, which are asked for again every time. The app rests on a consistent estimator, so this matters more than which of two fair foods is taken. Rasmus, 2027-01-01: look into it and make the linking stable.

## What will change

The food the model links a name to is remembered on the phone, and the same words get it again without asking. What the person chose always wins. The memory is dropped when the food database or the linking instructions change, so a better answer is not kept out by an old one.

## How it is checked

How often a name changes food with its company is measured first (spend cap $0.30). Then tests and typecheck.
