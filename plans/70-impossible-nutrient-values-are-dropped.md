# #70 Impossible nutrient values are dropped

Scope: project

## What this is about

Rasmus, 2026-12-30: fix it, after the agent found an Open Food Facts record stating 1,307.5 g of salt per 100 g (barcode 8906033741441). One such value dominates a week's salt figure.

## What will change

A nutrient value that cannot be true per 100 g is treated as unknown: more than 100 g of anything counted by weight, or more salt than the protein, fat and carbohydrate leave room for. It applies to what Open Food Facts returns, to a photographed label, and to products already stored on the phone, so the bad record needs no action by anyone. The model then estimates the missing value as it does for any nutrient a label leaves out.

## How it will be checked

Tests with the real record's values, the test suite and the typecheck.

## Outcome

Built as planned: `withoutImpossible` in core, applied where Open Food Facts results, photographed labels and stored products are read. Checked against a real backup: of 93 stored products it changes only the one with 1,307.5 g of salt. Tests and typecheck pass. A wrong value that is still possible gets through.
