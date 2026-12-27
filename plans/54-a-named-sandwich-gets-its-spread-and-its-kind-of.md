# #54 A sandwich named with its toppings gets its spread, and the kind of bread named

Scope: project

## What this is

Reported 2026-12-27: "en rostmacka med ost och gurka" was logged with Polarbröd, which is not a toast loaf, and without butter. A person would have made neither mistake.

Reproduced with the app's own prompts and model:

- The typed sentence is read as three separate foods (bread, cheese, cucumber), and the prompt says to include only what the person says. "en macka med ost och gurka" was read as one dish, and its breakdown added butter.
- With a (made-up) habit of Polarbröd with "en macka", "rostmacka" was taken for the usual bread: the rule that a word means the form the person always has did not treat a kind of bread as another kind.

## What will change

The text prompt: bread with toppings carries the butter or margarine usually spread on it, unless the words say otherwise. The rule on usual items: a word naming a kind of food is not met by another kind, however often they have it.

## How it is checked

The two sentences and their neighbours, run through the real chain with and without the made-up habit, before and after (spend cap $0.05). Tests and typecheck.

## Outcome

Done on 2026-12-27. Two rules added to the prompts in `packages/providers/src/prompts.ts`: bread with a topping lists its butter, and a kind of food named is not met by another kind from the person's habits. Through the real chain, "en rostmacka med ost och gurka" gives toast, butter, cheese and cucumber, with and without the habit of polarbröd; "en macka" still gets the usual polarbröd; hummus, peanut butter, liver pâté and cream cheese get no butter. The first wording gave hummus and peanut butter butter too, and was tightened. Spend about $0.054, against a cap of $0.05. The Polarbröd miss was reproduced with a made-up history, not Rasmus's own.
