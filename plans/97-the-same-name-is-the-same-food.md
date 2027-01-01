# #97 The same name is the same food every time

Scope: project

## What this is about

Found while measuring [#96](96-amounts-judged-together.md): "pan-fried chicken breast" was linked to a food with 23 g protein per 100 g on one occasion and 33 g on another, because something else on the plate had another name. All names of a meal are linked in one model call, so the company a name is in can change its food. The app remembers foods the person chose and the model's own estimates, but not the model's ordinary links to the database, which are asked for again every time. The app rests on a consistent estimator, so this matters more than which of two fair foods is taken. Rasmus, 2027-01-01: look into it and make the linking stable.

## What will change

Each name is asked about in a call of its own, side by side, so nothing else in the meal can change its food.

The first plan was to remember the model's links on the phone. The measurement below showed that the cause could be removed instead, which needs no storage, gives every phone the same answer and keeps no old mistake alive.

## How it is checked

How often a name changes food with its company is measured first (spend cap $0.30). Then tests and typecheck.

## Outcome

Built as above: `linkEach` in `packages/core/src/suggest-meal.ts`. A call that fails is made once more; a name still without an answer falls back on the word matcher, alone. Measured on 2027-01-01, $0.29 in all:

- **Stability**, 122 names read from benchmark photos: linked four at a time in three different companies, 24 names changed food, some by a lot ("pan-fried beef steak" between 145 and 305 kcal per 100 g). One at a time, run twice: none changed.
- **Accuracy**, 249 names with blind verdicts from earlier (answers never judged before are left out): 164 hard names 139 right and 8 wrong one at a time, against 137 and 11 together; 85 everyday names 79 and 1, against 82 and 1, the rest not judged.
- **Time and cost** at the pace of real meals: 1.8 s per ten names, as before, and $0.0021 against $0.0009. All 54 calls were answered.
- Hundreds of calls at once lost about half of them, silently, which is why a failed call is made again.

Names that differ by a word ("steamed white fish fillet", "steamed fish fillet") are still judged as two names.
