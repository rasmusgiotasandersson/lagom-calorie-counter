# #62 Two breads on a plate are two foods

Scope: project

## What this is

Reported 2026-12-28, with the photo: a julmust bun and a slice of vörtbröd, each with ham and mustard, and the app "still works badly". Run on the photo with a made-up history, the two breads came out as one, "vörtbröd".

## What will change

The reading of a photo looks at each piece of bread and lists different breads separately.

## How it is checked

The real photo through the whole chain, several times, with and without words (spend cap $0.20).

## What was found (2026-12-28)

The instruction did not help, and was not kept: today's photo model, Gemini 3.1 Flash Lite, says the bun and the slice are the same kind of rectangular dark slice also when asked only about the bread. One photo, three runs each, same instruction:

| Model | Both breads seen | USD per photo | Seconds |
|---|---|---|---|
| google/gemini-3.1-flash-lite (today) | 0 of 3 | 0.0019 | 2 |
| google/gemini-3.5-flash-lite | 0 of 3 | 0.0027 | 2 |
| google/gemini-3.8-flash | 1 of 3 | 0.0140 | 28 |
| openai/gpt-6-luna | 0 of 3 | 0.0005 | 6 |
| anthropic/claude-haiku-5.5 | 3 of 3 | 0.0014 | 11 |

Spend about $0.10.

Haiku 5.5 was already compared, in [the benchmark](../tools/model-bench/bench/results.md) of 2026-11-24 (80 weighed Nutrition5k dishes): per-meal calorie error 70.9% against 29.6% for Gemini 3.1 Flash Lite, mass over-estimated by 48%. It does not replace today's model. Open, waiting on Rasmus: whether a second model is asked only which breads are on the plate, leaving amounts to today's model. That is one more call per photo with bread, untried beyond this one photo. Until then, naming the breads with the photo works.
