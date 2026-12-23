# #43 An added food's amount is estimated by the model

Scope: project

A family member added cheese to a sandwich and got 100 g, the app's starting value for anything added by hand (2026-12-23). Rasmus: the model estimates all amounts, and an added ingredient is estimated from the photo.

With an API key, a food added to a meal (searched, typed or scanned into a meal with a photo) and an ingredient added to a dish get their amount from the model: from the meal's photos when they are still kept, else from the words and a usual helping, with the other items as context. An amount the person types first stands. Without a key, or if the call fails, the old starting value stays, and a failure says so.

## How it will be checked

Tests of the editor, the prompt and the amount's correction factors. What the model answers from a photo shows on the phone.
