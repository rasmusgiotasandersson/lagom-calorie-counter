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
