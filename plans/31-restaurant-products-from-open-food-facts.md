# Find restaurant products in Open Food Facts

Scope: project

Rasmus, 2026-12-21: searching "McDonald's medium fries" in the change menu gave only unrelated foods.

## What is wrong

- Open Food Facts files restaurant items under made-up numbers that fail the barcode check digit, and the adapter drops every hit that fails it.
- The product results are listed under fifteen database foods, so with no good database match they are out of sight.

## What will change

The check digit is for numbers read off a photo or by the camera; a code Open Food Facts itself gives is accepted as it is. In the food search, products come first when no database food is a confident match.

## How it is checked

A provider test, and the same search run against Open Food Facts (free).

## Outcome

Fixed on 2026-12-21 as planned. Against Open Food Facts, "McDonald's medium fries" went from no hits to the UK entry (296 kcal per 100 g, 114 g a serving) first, followed by US entries. Those give 100 g as a serving, which looks wrong. The picker's new order has not been seen on a phone.
