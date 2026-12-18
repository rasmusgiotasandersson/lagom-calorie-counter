# The formula's error in two parts

## What it is about

The prior for maintenance has a spread of 10% for the formula, the round figure formulas are commonly quoted at. That fits the resting rate from Mifflin-St Jeor. Maintenance is that rate times an activity factor judged from a few answers, whose error adds to it. 10% is likely too narrow, which makes the filter too sure of the formula in the first weeks.

## What will change

- `formulaShare` is split into the resting-rate error and the activity-factor error, each from the literature. They are combined as independent multiplicative errors (hypot), like the photo bias.
- Cross-checked against studies that compare predicted total energy expenditure directly with doubly labelled water (the reference measurement of total energy use).

## How it is checked

- The sweep, with the formula off by the new spread.

## Outcome

Done on 2026-12-14. A research subagent searched the literature, and its figures are in the doc comments and in architecture.md's table. PubMed and the EU documents would not load for it, so it read search snippets and abstracts. The percentages below are its conversions, or mine, from shares within ±10% or from spreads in kcal.

- **Resting rate: 9%.** Three validation studies of Mifflin-St Jeor put 71–87% of healthy adults within ±10%. Read as a normal spread, that is 7.5–10%. Older people with obesity do worse (43% within ±10%), but that is not the app's typical user.
- **Activity factor: 13%.** No study measures it for answers like the app's. It is therefore what is left of the error of whole predicted maintenance against doubly labelled water once the resting rate's is taken out. That whole error is about 16%, from one study of people over 65 (Porter 2019, a spread of about 335 kcal), and √(16² − 9²) ≈ 13%. This is the weakest number. A better source is the 2023 National Academies energy equations' error against doubly labelled water, which the subagent could not extract.
- **The prior's spread** goes from 11% to 16%, about 400 kcal at a maintenance of 2,500.

The sweep shows the trade:

- **The formula 12% off:** at four weeks the error is 153 instead of 159 kcal, and coverage 98% instead of 97%.
- **Noisy data:** messy life is 270 instead of 251 kcal off. A wider prior gives up a slightly wrong formula sooner, also for noisy data.
- **A correct formula:** the diet starts are 139 instead of 122 kcal off, and 201 instead of 164. Coverage stays at 96% or higher everywhere.

A test that every-third-day weigh-ins give a narrower range than weekly ones no longer held on four weeks. With four weigh-ins, maximum likelihood fits the scatter low (0.46 kg against a true 0.7). That narrows the range about as much as the missing days widen it. The test now only checks that daily weigh-ins beat both.

The subagent also reported on labels and portions, for the next item:

- **Labels:** packaged foods averaged about 4–8% more energy than declared, a steady bias per product.
- **Package fill:** about 2% spread around the declared weight. This is an inference from the EU tolerances.
- **Portions described in words:** about 20–30% error per item, from sources it could not trace fully.

Commits: 5751a58 (claim), and the commit that adds this outcome.
