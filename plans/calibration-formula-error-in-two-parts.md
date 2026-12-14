# The formula's error in two parts

## What it is about

The prior for maintenance has a spread of 10% for the formula, the round figure formulas are commonly quoted at. That fits the resting rate from Mifflin-St Jeor. Maintenance is that rate times an activity factor judged from a few answers, whose error adds to it. 10% is likely too narrow, which makes the filter too sure of the formula in the first weeks.

## What will change

- `formulaShare` is split into the resting-rate error and the activity-factor error, each from the literature. They are combined as independent multiplicative errors (hypot), like the photo bias.
- Cross-checked against studies that compare predicted total energy expenditure directly with doubly labelled water (the reference measurement of total energy use).

## How it is checked

- The sweep, with the formula off by the new spread.
