# #43 An added food's amount is estimated by the model

Scope: project

A family member added cheese to a sandwich and got 100 g, the app's starting value for anything added by hand (2026-12-23). Rasmus: the model estimates all amounts, and an added ingredient is estimated from the photo.

With an API key, a food added to a meal (searched, typed or scanned into a meal with a photo) and an ingredient added to a dish get their amount from the model: from the meal's photos when they are still kept, else from the words and a usual helping, with the other items as context. An amount the person types first stands. Without a key, or if the call fails, the old starting value stays, and a failure says so.

## How it will be checked

Tests of the editor, the prompt and the amount's correction factors. What the model answers from a photo shows on the phone.

## Outcome

Built as planned (2026-12-23). The model call is one of its own (`estimateAmount`), so adding a food never changes the meal's other items. It also says whether the amount is stated or a standardized product's fixed size, which no correction then touches, so a scanned chocolate bar keeps its size. Items added by hand now keep the estimate as `suggested`, so what the user corrects teaches; they still count as the user's own when the meal is estimated again. Tried on the real model without photos ($0.0004 of a $0.05 cap): cheese on bread 30 g, "3 slices" 45 g, a Snickers 50 g. Translations reviewed for $0.0061. Not tried with a photo or on a phone.
