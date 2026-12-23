# #44 With a photo, only a standardized product keeps a known size

Scope: project

Rasmus (2026-12-23): a Snickers is a Snickers, but cooked food, fruit, cakes from a bakery or home-baked, nearly everything is judged better from the photo, and no size can be hard-coded. Without a photo, the known size is the best there is.

So a piece weight known from before (an earlier item, a product) replaces the estimate from a photo only for a standardized product, not merely because it lies within the model's range as [#41](41-a-known-piece-weight-never-overrides-the-estimate.md) had it. From words alone nothing changes.

## How it will be checked

Tests of the resolution, with and without a photo.

## Outcome

Built as planned (2026-12-23): `holds` gives a known piece weight to a photographed item only when the model calls it standardized. The weights of recent meals, listed when a photo comes with words, are unchanged in the prompt. This does not change the soup: there the model itself answered 450 g both times, with nothing known to copy.
