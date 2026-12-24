# An item added by hand gets the model's amount and a practical unit

Scope: project

Reported by Rasmus (in chat): a spread added by hand starts at 100 g. The practical unit is a thin layer on a slice of bread, about 5 g, and for cheese one thin slice from a cheese slicer.

## What changes

- An item added with the add button is sized by the model once it has a food, as dish ingredients and scanned products are.
- The model is told that the unit is what a person steps by: spreads by what goes on one slice of bread, sliced cheese by the slice.

## Checked by

Unit test of the editor and a live trial with a stated spend cap.
