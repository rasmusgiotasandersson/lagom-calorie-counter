# #85 The bar shows the energy need too

Scope: project

## What this is about

Rasmus, 2027-01-01, after [#83](83-the-bar-shows-what-went-over.md): colour coding is good, but the energy need should show in the bar as well, and the target and the need can come in either order. Agreed from a drawing.

## What will change

Both bars on Today always carry a named line at the target (goal) and one at the need. The fill is petrol up to the target, marker yellow over the target but under the need, and orange over both. The bar's whole width is the largest of eaten, target and need. The week bar compares with the week's budget and the week's need, and keeps its pace line, unnamed, while it differs from the budget.

## How it is checked

Tests of the proportions in every order and of the week's need, typecheck, and the component rendered to a picture.

## Outcome

Built as agreed; `Budget.weekNeed` is the week's need. Tests and typecheck pass, the translation review cost under one US cent, and the bar component was rendered to a picture through a stand-in for React Native. Not seen on a phone.
