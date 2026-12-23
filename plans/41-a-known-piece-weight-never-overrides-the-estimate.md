# #41 A known piece weight never overrides what the model judges

Scope: project

Rasmus, 2026-12-23: a lussekatt was suggested at 36 g, the piece weight of an earlier one, and was about 70 g. The model should make its own judgement and accept a stored piece weight only when it falls inside the range the model itself estimates, or when it is clearly the same standardized product. The same kind of bake says nothing about its weight: every bakery and home baker has its own size.

## What will change

With each item the model also gives a low and a high weight, and says whether it is a factory-made product whose pieces all weigh the same. A stored piece weight (from an earlier item or a product) is used only for a standardized product or when count × piece weight lies in the range; otherwise the model's estimate stands, with what has been learned from corrections, and gives the piece its weight. The model is told that a listed weight of something baked or cooked is no evidence.

## How it will be checked

Tests of both cases, and a small paid run that the model fills in the new fields sensibly (cap $0.05).

## Outcome

Built as planned (2026-12-23). `holds` in core/suggest-meal.ts applies the rule to earlier items' and products' piece weights. An answer without a range keeps the known weight. The range is scaled by the same factor as the estimate, so learned corrections count.

A paid run by words only (four sentences, $0.0037) filled in the fields sensibly: "en lussekatt" 36 g (30–45, not standardized, the earlier one), "en stor hembakad lussekatt" 60 g (50–80), "två pepparkakor" standardized. No photo was tested, since none of the lussekatt is kept; whether the listed weight still pulls the model's estimate from a photo shows on the phone.

My earlier proposal to also change the piece weight when the total is edited was left out: half a piece typed in grams would redefine the piece.
