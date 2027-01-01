# #99 A usual food is asked about before it is used

Scope: project

## What this is about

Rasmus, 2027-01-01: the "As usual" badge with its "Not my usual" button is strange and hard to understand. What he meant by a question is a box that comes up when the app wants to use a habit, and asks first whether it is what it thinks it recognizes. He approved the rule below.

## What will change

The app never takes a food from what the person had before without asking. While estimating, a box asks "Is this <name>?", one food at a time. Yes uses it; No, or closing the box, looks the food up from the words or the photo as if there were no such habit. Nothing is asked when the person wrote the food's own name, or pointed back themselves ("same as yesterday", "another one"). It asks every time. The badge and its button go.

## How it is checked

Core tests on made-up figures, typecheck, and the check for "pointed back" against the real model.

## Outcome

Done 2027-01-01 as planned. The question is a step of the core's resolving (`confirmUsual`), after the words have had their say and before anything is taken from the earlier food, so a no costs no second estimate. The amount stays the one estimated. Whether the words point back is a new field in the answer that already checks them; the real model was right on 20 of 20 (about $0.004), and the two new translations were corrected by the review ($0.012). The box has not been seen on a phone.
