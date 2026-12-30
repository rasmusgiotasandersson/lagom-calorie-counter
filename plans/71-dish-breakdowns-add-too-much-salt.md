# #71 Dish breakdowns add too much salt

Scope: project

## What this is about

Rasmus, 2026-12-30: fix the dish breakdowns, with paid test runs capped at $0.25, and correct what is already logged too, without anything to do by hand. A model breaking a dish into ingredients can put in several times the salt food holds, among other ways by giving "salt and spices" as one ingredient that is then counted as all salt.

## What will change

The instructions for breaking down a dish say how salt is given, tried against the salt values of Livsmedelsverket's (the Swedish Food Agency's) own prepared dishes until it does better than now without making calories worse. Dishes already stored that a model made are corrected once, automatically. Amounts a person gave are left alone.

## How it will be checked

Old and new instructions run through the app's own breakdown and food linking on the same dishes; salt and calories per 100 g compared with the agency's values. The repair is tried on a copy of real data.
