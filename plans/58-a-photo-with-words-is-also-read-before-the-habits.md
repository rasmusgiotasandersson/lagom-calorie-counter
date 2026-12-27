# #58 A photo with words is also read before the habits

Scope: project

## What this is

Rasmus, 2026-12-27: solve the photo with words too. Since [#55](55-a-photo-shows-what-kind-of-food-it-is.md) a photo without words is read before what the person usually has is brought in; with words the list still went along, and soft bread could still be logged as the usual crispbread.

## What will change

A photo with words is read without the list as well. The reading says whether the words point back to something eaten before ("en till"), which only the earlier meals can tell; if so it is read again with them, as before. Otherwise what was seen is matched to the usual foods afterwards, with the words.

## How it is checked

Tests; the screenshot crop with words and a made-up habit, and words that point back, through the real chain (spend cap $0.10).

## Outcome

Done on 2026-12-27 as planned. Two misses found on the way and fixed: an English example in the instruction made the model name bread in English ("soft white bread"), which also touched photos without words since #55; and "macka med ost" lost its butter when the list was no longer sent, so the rule that bread with a topping has a spread now applies to photos with words too. The screenshot crop without words now reads as "mjukt grovt bröd" (4 of 4), where the bread was in fact white; not tuned, since the crop is far smaller than the photo. Spend about $0.09.
