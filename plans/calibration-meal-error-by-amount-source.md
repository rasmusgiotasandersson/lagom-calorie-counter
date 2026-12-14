# Meal error by where the amount came from

## What it is about

Calibration gives every meal the photo benchmark's error, 0.40 of its kcal. Much of the error of a photo estimate is the amount, and a weighed amount or a whole package read off a barcode is nearly exact. The label's own error follows the product, so it is the same each time the product is eaten. It is a steady bias, which maintenance absorbs because it is counted in the app's own kcal, not noise. Giving such items the photo's error makes the filter assume more noise in intake than there is, so it learns more slowly than it could.

## What will change

- The error of a meal is summed over its items, each by where its amount came from (`suggested.from`: photo, words, stated).
- Photo amounts keep 0.40. Stated amounts get a small random error with a stated reason: the label's tolerance and the spread of package weights, from the research below.
- Words amounts: to be decided from the research. A described portion ("two slices") is likely between the two.
- `DayIntake.kcalSquares` becomes the sum of each item's (share × kcal)², so the share moves into the app.

## How it is checked

- The sweep: a person who weighs everything learns faster, and coverage holds.

## Outcome

Done on 2026-12-14. `amountSource` in `core/calibration.ts` reads each item's source, and `amountSquares` gives a meal's kcal squared per source. `DayIntake.squares` replaces `kcalSquares`, and the shares stay in `CalibrationSettings`, so the sweep can still vary them. The share did not move into the app, as the plan proposed.

| Source | Share | Reason |
|---|---|---|
| Photo | 0.40 | The benchmark |
| Words | 0.30 | Portion-estimation studies put a portion described in words at 25–30% off. This came from the research subagent and could not be traced to one measurement |
| Weighed (a food from the tables) | 0.10 | Reasoned: how a serving differs from the table's value, beyond the part that repeats for the same food |
| Packaged (a product with its own label) | 0.05 | The fill's spread, about 2% under the EU rules on average quantity, plus batch variation. The label's deviation repeats for the product, so it is a steady bias, which maintenance absorbs |

How each item is classified:

- **A typed weight counts as weighed.** That is both the model's `stated` and an item added by hand. This overstates its precision when the weight was a guess.
- **Items from before the source was kept** count as photo when suggested live, and as weighed otherwise.

What the sweep showed: weighing every meal takes the error after four weeks from 153 to 113 kcal, with coverage at 99%. The weighed and packaged shares at half or double change nothing. Once intake is that precise, the scale's scatter decides how fast the filter learns, so these two reasoned numbers need no better source.

Commits: 5751a58 (claim), and the commit that adds this outcome.
