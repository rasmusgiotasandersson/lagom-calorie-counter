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
