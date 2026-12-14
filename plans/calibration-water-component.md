# Water and glycogen as a component of calibration

## What it is about

Calibration treats every kilogram on the scale as tissue worth 7700 kcal. When intake changes a lot, part of the change on the scale is water and glycogen, which carry almost no energy. Without anything for it, a simulated diet start (intake cut by 600 kcal, 1.5 kg of water lost over six days) puts maintenance 389 kcal too high, and the stated range holds the truth 19% of the time (architecture.md, "What the simplifications cost"). The water rule that was removed on 2026-12-14 handled this with four unreasoned numbers: a 400 kcal change in weekly average intake triggered 10 days during which the trend weight could move an extra 0.4 kg a day.

This proposes a component with reasoned numbers, of which the one that matters most is learnt from the person's own weigh-ins.

## The physiology the numbers come from

These are commonly cited figures, not measured here; each can be questioned on its own.

- **Glycogen store.** An adult holds roughly 400–500 g of glycogen: about 100 g in the liver and 300–400 g in muscle. Trained people and those eating many carbohydrates hold more.
- **Water bound to it.** Each gram of glycogen is stored with about 3 g of water (published figures run from 3 to 4). The whole store is therefore about 1.6–2.5 kg of scale weight.
- **What empties it.** Mostly carbohydrate intake, not energy as such: an energy deficit with a normal share of carbohydrate empties the store only partly, while a low-carbohydrate diet empties most of it within a few days. Refilling is as fast.
- **How fast.** Liver glycogen goes within about a day of little carbohydrate, muscle glycogen in a sedentary person over a few days; refilling takes one to three days.
- **Gut content** also falls when less food is eaten, by a few hundred grams, within a day or two. It follows the amount of food rather than its carbohydrate, and is folded into the same component here (see the decisions).

## The proposal

A fourth number in the filter's state, **s**: how many kilograms the scale moves when carbohydrate intake moves from the person's usual level to none, in steady state. A weigh-in then observes the trend weight plus s times a known signal:

- **The signal** g(t) is how far recent carbohydrate intake is from the person's usual, as a share: each day it moves a third of the way toward (that day's carbohydrate / the typical day's carbohydrate − 1). A third a day is a time constant of three days, from the depletion and refill times above. On days that are not complete, carbohydrate is unknown and the signal is let to decay toward zero, as if the day were typical.
- **s is learnt.** It starts from physiology, 1.5 kg (about 75% of a ~2 kg store, since no ordinary diet empties it completely), with a spread of 0.75 kg, so 0 to 3 kg is the plausible range. A person whose carbohydrate varies (weekends, a diet start) shows their own s in their weigh-ins, and the filter learns it like it learns maintenance; a person whose carbohydrate never varies leaves s at the prior, where it does nothing because the signal is zero.
- The model stays linear and normal, because the signal is computed from the logged carbohydrate before the filter runs and s enters as a coefficient on it. The likelihood can compare the model with and without the component on the same data.
- **Not counted:** the energy of the glycogen itself (about 4 kcal a gram, so 1,600–2,000 kcal for a whole store, spread over the days it empties). It is small against the intake error, and leaving it out keeps the energy equation as it is.

## What it needs

- Daily carbohydrate beside kcal in `DayIntake`. The app already has it per meal (`dayTotals`), and the export has `carbs_g`.
- Simulated people who eat carbohydrate and carry glycogen water by the same physiology, so the diet-start scenario is no longer the filter's own guess: a normal diet cut in energy, and a low-carbohydrate start.

## How it is checked

- The diet start in the sweep: coverage back near 95%, and the error near what the old rule achieved (159 kcal), on both kinds of diet.
- A person with no change in carbohydrate gets the same answer as without the component.
- The sweep at half and double for the prior of s, the time constant and the bound-water ratio.
- On a longer export of Rasmus's data: the likelihood with and without the component, and the s it learns.

## Decisions

Rasmus took all three recommendations on 2026-12-14.

1. **What drives it: carbohydrate or energy.** Carbohydrate is the physiology and separates a low-carbohydrate diet from an ordinary deficit; energy is what the old rule used and needs no new data, but treats both diets alike. Recommendation: carbohydrate.
2. **s learnt with a prior, or fixed at 1.5 kg.** Learnt costs one more number in the state; fixed is simpler but cannot fit a person whose store or diet differs. Recommendation: learnt.
3. **Gut content folded in** rather than a second component driven by food amount: one more component would have its own size and speed, and one person's data will not tell the two apart. Recommendation: fold it in.
