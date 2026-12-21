# A named chain beats the usual food

Scope: project

Rasmus, 2026-12-21: "McDonald's medium fries" was logged as the Aviko frozen fries he had scanned before, and on another try as database oven fries.

## What is wrong

Reproduced with his backup: the model took his usual Aviko fries for words naming another brand, or did not see a chain's menu item as a product at all, so Open Food Facts was never asked.

## What will change

The prompts say that a chain's menu item is a product, named as the person wrote it, and that a named brand or chain is never a usual item of another one.

## How it is checked

A paid run with his history (cap $0.05): the words with McDonald's, and plain "pommes", which should still be the usual one.

## Outcome

Done on 2026-12-21. With his history, "McDonald's medium fries" gave McDonald's Fries, 114 g, 4 of 4 (before: Aviko or oven fries), and "pommes" still gave Aviko. Spend $0.013 in all. The Swedish "mellan pommes från McDonalds" still ends at a database food, since Open Food Facts has these items under English names only.
