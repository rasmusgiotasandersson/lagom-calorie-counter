# #79 Half a piece is counted as half

Scope: project

Reported: half a fruit, said in words, was logged as one piece. The model gave half a piece's weight but a count of 1, since the rule for counting said nothing about parts of a piece.

## Outcome

One sentence in the rule: a part of a piece is that part (0.5, 0.25, 1.5). Tried against the model (0.03 USD): halves and one and a half came out right three times of three, with and without history, and whole ones stayed 1. Not part of [#77](77-a-bought-product-from-a-link-gets-the-makers-values.md): nothing there touched how amounts are read.
