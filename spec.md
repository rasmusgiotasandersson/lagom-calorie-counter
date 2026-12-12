# Product & architecture spec

Status: v0.1, approved by the owner on 2026-11-23.

## Vision

A phone app for effortless calorie and nutrition tracking. Snap a photo of whatever you are about to eat, get an editable suggestion, and the app does the rest. Over time it calibrates the calorie target against the user's weight trend, so absolute estimation errors matter less than consistency.

Hobby project first, personal tool first, business possible later. Keep doors open but build nothing speculative.

## Core user flow

1. Open the app, snap one or more photos, write what you eat, or both. A photo goes straight to the model, with no button press between taking it and the suggestion. Words are optional context with a photo (the dish's name, what is in it, how much); written after the photo, they offer Update, which asks the model again from the same photo and the words. Words alone are written first and then estimated.
2. One multimodal model call (one that reads images and text) returns structured JSON: items, estimated grams per item, confidence.
3. The user sees an editable suggestion: rename, amend, clear and type, choose another food (the item then takes that food's name, which can still be edited), adjust the amount by a count, with − and + for one step less or more and a field that takes fractions ("1/2", "1,5"), or by grams. A step is one piece for food counted in pieces (biscuits, buns, slices, eggs, fruit, packages): two biscuits are "2 pcs" and stepping goes 3, 4, 5. For a dish a step is one portion, the plate as estimated. The grams and calories the count amounts to are shown beside the stepper and follow each step (for pieces with the weight of one piece: "à 4.5 g = 9 g · 42 kcal"). The weight of one piece is a small field the user can correct (the model may guess 7 g for a gingerbread biscuit that weighs 4.5 g): the count stays and the amount follows, whereas editing the grams keeps the weight of a piece and changes the count. A corrected weight is remembered for the product the item is, so the next time that product is eaten in pieces the count is multiplied by the remembered weight instead of the model's guess; the same holds for an item repeated from an earlier meal, and for a weight printed on the package ("1 kaka ca 4,5 g"), which the model reads from a label photo. A weight the words state ("200 g") is kept as stated; only the weight of one piece changes. Tested 2026-12-07 on six sentences ($0.0034): two gingerbread biscuits, three Riesen, two slices of rye bread, a glass of milk and a banana came back counted in pieces; lasagne, porridge, lingonberry jam, butter and cheese as amounts.
4. Each item resolves to nutrients:
   - Primitive food: look up in a standard food database.
   - The user's text outranks the photo about what the food is and how much was eaten, and it also goes to the recipe breakdown below.
   - Photos and words are two ways to say what was eaten, on an equal footing: the same suggestion, the same matching, the same learning from corrections. What differs is only how each weight came about. The model marks it as judged from a photo, judged from words (pieces, a cup, a pack, a typical portion: the model chose the weight), or stated (the words give the weight or volume itself). A stated weight is taken as given. A judged one learns from the user's corrections (see Models), and only a weight judged from a photo gets the photo gram correction, since that is what it was measured on.
   - Composite dish: a model decomposes it into a recipe of primitive ingredients with grams, each mapped to the database. The recipe is viewable and editable (e.g. tzatziki with extra olive oil, or a less fatty cream): amounts, the food behind an ingredient, adding and removing. The dish keeps its title, and its weight follows its ingredients. The edited version is used the next time the dish is logged under that title; if the user also writes something about it then, the model starts from that version and changes only what the text says. Ingredients that matched no food are listed as not counted until a food is picked.
5. The meal is logged locally. Changing amounts, foods or ingredients recomputes locally with no further model call.
6. Changing the meal's text offers Update, which recognizes the whole meal again from the original photos and the new text. The model is told every change so far, and what the user set by hand (amounts, chosen foods, ingredients, added items, leftovers) stays. It runs only on that tap, since it is a paid call that rewrites the items; saving with a changed text that was not used asks first whether to update and then save, or save without it. Renaming one item changes only that item: a food is found for the new name, and its amount stays.
7. Editing follows one rule everywhere. What the user logs (a meal, leftovers, a weigh-in) is saved with an explicit Save, which on the meal screens sits in a bar fixed to the bottom with the meal's total, and going back with unsaved changes asks first. Settings and the profile save as they are changed. Deleting a meal or a weigh-in happens at once, with Undo in a brief notice.
8. The photos are kept on the phone for 48 hours after the meal is saved, so that this works on saved meals too, and are then deleted. A meal left unsaved keeps nothing.

### Packaged goods

- A package is identified and looked up rather than estimated. The same photo or text as for any meal is used; the model marks packaged products and reads brand, product, variant, printed size and how many packages are eaten.
- Lookup order: products the user has logged before (stored on the device with their values), then Open Food Facts by name. A product is linked without asking only when its name agrees word for word and equally good candidates agree on calories. Otherwise the model picks the same product from up to four candidates, in the meal's linking call: brand words and sizes may differ, the variant may not. If none is the same, or the call fails, the plain food from the bundled database stands in (Fazer Mjölkchoklad counts as Mjölkchoklad), so the meal's calories are never left at zero. The user can still pick another candidate. Tested on 12 Swedish packages (2026-11-27, $0.0008): asked about Fazer Mjölkchoklad and Arla Mellanmjölk, it chose the right product and size both times. The choice is remembered, so the same package is found at once the next time.
- The food search shows products too, below the database's foods: the user's own first, then Open Food Facts, for an item or for an ingredient of a dish. A picked product keeps the item's amount, not the package size.
- Several photos of one package (front, nutrition table, ingredient list, barcode) are worked out together, with no database needed: values and size from the label, name from the front. The label is read in a call of its own, made only when the first call sees one package with a label in view, because small print needs larger photos than plates do. With an ingredient list but no nutrition table, the list is broken down like a dish. The ingredient list is kept with the product.
- The food search can also scan a barcode or read photos of a package, so a misrecognized item or a dish's ingredient (polarkaka taken for ostfralla) can be corrected with the exact product. An unknown barcode offers photographing the package instead.
- A barcode can be scanned instead. A product already logged, or one in Open Food Facts, is ready at once with no model call. An unknown one asks for photos of the package once.
- If nothing fits, the item falls back to a generic food with the model's weight, and the app says so. A photo of the nutrition table, the barcode or both makes it exact: the model copies the table and the digits under the barcode, whose check digit (a built-in control number) must be right. The label in hand outranks the database.
- Amount: packages eaten times the size, where the printed size outranks the stored one. No photo gram correction. Drinks are kept in millilitres, so their density does not matter. When that is more than three times what the photo shows, the photo's weight stands: a loose piece of a product the model knows (one Annas gingerbread biscuit, the brand familiar from earlier meals) is not its 375 g box. Its values still come from the product.
- Values are rejected when calories do not fit fat, protein and carbohydrate, which catches misread digits and kJ taken for kcal.
- Labels state few vitamins and minerals. What is not stated is unknown, never zero.
- Tested on 20 typed-in Swedish products (2026-11-25, live lookups, no photos): 11 were linked without asking, 8 offered candidates (not always including the right variant) and 1 was not found. With the real model (2026-11-25, $0.04): the nutrition tables of six products photographed for Open Food Facts were all read usably, the barcodes were not in view. On fronts it sometimes missed the brand, or named a size that differs from the database's. From words alone it filled in sizes nobody stated, so a size counts there only if its number is in the text. On 10 benchmark plates the package rules changed the total of one (60 to 45 g) and none was taken for a package; too few to rule out a small effect.
- Next, if many products fall through: web search by the model.

### Leftovers

- The user photographs the plate when it is served and logs it as usual. If some is left uneaten, they open the meal, tap "Leftovers" and photograph what remains. Until then, the meal counts as eaten in full, and nothing has to be done for a plate that was finished.
- The model gets the leftovers photo and, as text, the names of the meal's items, including the user's corrections. It answers with the grams of each item that remain, which the app corrects and divides by the served grams to get the share. The first photo is not needed, and the leftovers photo is dropped after the call.
- The item list ties the second photo to the first, so the foods match. The model is asked for grams and is not told the served weights. Tested on 25 benchmark photos with known weights (2026-11-24), where the photo stood in for the leftovers of a larger serving: asked for shares of the stated weights, the model overstated what was left and the eaten amount came out at 77% of the truth (71% on the 13 photos not used to notice this); asked for grams it came out at 111% (109%). The error for a single item was about the same either way. Bones, peel and other inedible remains do not count as leftovers.
- The user sees one control per item with the eaten share, filled in by the model and editable. The same controls work without a photo, for a quick "ate about three quarters".
- Each item keeps both the served and the eaten grams, so a leftovers entry can be changed or undone. Nutrient totals use the eaten grams. For a mixed dish the share applies to the whole recipe.
- A leftovers photo covers everything logged in that meal, including second helpings added to it.
- It costs about as much as one recognition call. The test above did not use real leftovers, which are smeared and partly hidden: the model benchmark has no before-and-after photos of meals.

## Nutrition model

- Store the full nutrient vector per ingredient: energy, macros and detailed micronutrients (vitamins, minerals, fibre, fatty-acid classes where the source has them).
- Meals and days show kcal and macros. Vitamins, minerals and fatty acids are shown in the week in review, as weekly averages against the Nordic Nutrition Recommendations (see Week in review).
- Carbohydrate is stored one way for every source: available carbohydrate (what the body digests, the Nordic and EU definition Livsmedelsverket uses) with fibre separate, and energy counting fibre at 2 kcal per gram. USDA data and North American labels give total carbohydrate, which includes fibre, so importers and label reading subtract the fibre before storing. Model estimates are asked for in the same definition. Mixing the two would give the same food different calories depending on where it came from, which calibration cannot tell apart from eating more.
- A name is linked only to a food that is it: the same food in another state, fat content or cut, or the generic food it is a variety of (manchego: a hard cheese). Never another food of the same group, however close: vörtbröd is not sweet wheat bread (356 kcal against about 270). When the bundled database has no such food, an item's name is looked up among products, the user's own and then Open Food Facts, and the model picks one that is that food, of any brand; the item keeps its own amount. Automatic linking does not look among products for a recipe's ingredients; the user can pick a product for an ingredient in the food search. Tested 2026-12-03 ($0.0024): vörtbröd and manchego got products, polarbröd and tunnbrödsrulle estimates. On the 164 hard names ($0.022) the stricter rule fixed five wrong links (black pepper had been pepper sauce, wholemeal toast a gluten-free ciabatta) and left five names that had a near food without one (lactose-free milk, duck fat, vanilla sugar, chili flakes, oat cream): those now get a product or an estimate.
- When no food fits a name, the model estimates the nutrients itself rather than leaving the item without any: energy and macros at least, and the full nutrient vector where it can. Each value is marked as estimated.
  - Tested 2026-11-29 on 200 Livsmedelsverket foods across its food groups, by their Swedish names, with Gemini 3.1 Flash Lite ($0.10, about $0.0005 per food for 31 nutrients, 8 seconds per call of ten). Share of estimates within 25% of the database value (or within 5% of the nutrient's average, so near-zero values are not counted against it): energy 86%, protein 77%, fat 67%, available carbohydrate 64%, fibre 68%, sugars 63%, saturated fat 66%, salt 69%; vitamins and minerals 38-66%, lowest for thiamin, vitamin E, selenium and iodine. So energy and macros are usable as a fallback and vitamins and minerals are rough.
  - It mostly kept to the carbohydrate definition it was given: on the 19 foods with 5 g fibre or more (20 g on average), its carbohydrate ran 5.7 g above the database's, where counting total carbohydrate would have added the whole 20. Its energy matched its own macros (median gap 3 kcal).
  - Gemini 3.8 Flash, on 100 of the same foods: energy the same (83% against 86%), the macros somewhat better (fat 69% against 60%, carbohydrate 77% against 69%), vitamins and minerals no better, at almost four times the cost ($0.0019 per food) and 12 seconds per call. Not worth it for a fallback; Flash Lite stays.
  - These foods were named as the database names them, an easier case than a name the database lacks.
- Absolute amounts are the noisiest input, so prefer weekly averages and percentage bands over exact single-day figures.
- User corrections (recipes, portion habits) are saved as personal versions and reused.
- Photo names vary between photos of the same food, which limits remembering corrections by name. In the benchmark's 20 dishes photographed from above and from four sides (no hints, English, 2026-11-29), 44% of the side views' items had the same words as an item seen from above, 22% other words but the same best database match ("almonds, raw" and "almonds"), and 34% neither, mostly because the model saw another food (duck for chicken, sweet potato for squash). The same held for Gemini 3.5 Flash Lite and 3.8 Flash (42% and 47%). Hints of the user's own names make names converge (the list of what the user usually has now carries them): on the same 20 dishes in Swedish, with the overhead photo's names given as hints, 93% of the side views' items reused one of those names word for word, against 49% without hints ($0.06). A remembered correction is therefore used for the same words, and offered in the short list for names close to it, where the linking model judges it. Whether hints also lead the model to reuse a name for a food that is not the same was not measured: here the hints always came from the same dish.

### Food database

- Primary: Livsmedelsverket's Livsmedelsdatabasen. About 2,600 generic Swedish foods and dishes, each with 59 nutrient values including vitamins, minerals, fibre and individual fatty acids. Names come in Swedish and English. A public JSON API with no key is at `https://dataportal.livsmedelsverket.se/livsmedel/api/v1/livsmedel`. The licence is CC BY 4.0, so commercial use and an on-device copy are allowed if the app credits the Swedish Food Agency. The set is small enough to crawl once and bundle into the app's SQLite database for offline lookup.
- Fallback for foods it lacks: USDA FoodData Central, Foundation and SR Legacy datasets. These are CC0 public domain, offered as small JSON bulk downloads and rich in nutrients, but their names are English only and their foods mostly American.
  - Coverage checked 2026-11-29 against the 2026-10 Foundation, SR Legacy and Survey (FNDDS, foods and dishes as Americans eat them) files, 13,649 foods, 18 MB zipped. Of the 8 names in the linking comparison that no method linked acceptably, USDA has a food for 6: quail, tamarind, black pepper (asked in both languages), red pepper flakes ("red or cayenne") and dried oregano. It has fried shrimp only boiled or breaded, and fried chanterelles is not a food but a recipe (chanterelles and butter). It also has better stand-ins for names that were only near: blue cheese, maple and agave syrup, soba, cooked bulgur and couscous, sweet potato fries, sriracha, teriyaki and fish sauce. SR Legacy includes brand and fast-food entries (Hormel, Subway), which an import leaves out.
  - Built 2026-11-29: 6,686 USDA foods beside Livsmedelsverket's 2,606, with machine-translated Swedish names ($0.42). USDA fills gaps rather than competing: Livsmedelsverket's short list is unchanged and USDA's best four are added after it. Today's linking, blind-judged by a separate model: the hard set rose from 139 to 150 acceptable of 164, the everyday set stayed at 82 of 85. The model often takes a USDA food where Livsmedelsverket has an equivalent (66 of the hard names, 21 of the everyday ones), with acceptable nutrition but less consistency between sources. On the hard set linking took 3.2 seconds per meal against 2.2 before; on the everyday set 2.1 against 2.0.
  - Two follow-ups the same day. Marking USDA foods "(US)" and telling the model to prefer the Swedish one cut USDA picks from 66 to 39 but made linking worse (145 acceptable on the hard set against 150): it found nothing for manchego, pecorino and gorgonzola. Not adopted; accuracy matters more than which source a food comes from. The word lists' stand-ins (one dried spice for all) hid USDA's own black pepper and dried oregano, which scored 0 for their own names; a name is now also read as written. With that, the hard set reached 151 of 164 and the everyday set 83 of 85, the best of every method tried, at $0.0011 per meal and about 2 seconds. These runs measure linking alone: in the app, names still left without a food (chili flakes, cooked lasagna sheets) get the model's own estimate. Then USDA foods that repeat a Livsmedelsverket food were taken out of search, so each food is offered once with Swedish values. A model judged which those are, once, over the whole database (about $4.10): 1,110 of 6,686 USDA foods. A word-overlap rule tried first found only 174. Hiding them took away names the word matcher could find (USDA's "Tomato, paste" for Livsmedelsverket's "Tomato purée conc."), so a twin's names now lead search to its Swedish food as aliases. With both, the hard set scored 148 of 164 and the everyday set 83 of 85, against 151 and 83 before twins. Most of the difference is the linking model's run-to-run variation on bread names (egg bread or melba toast for toast) and the judge's on near-identical foods; the remaining weakness is that the short list is still built by the word matcher, which finds a food only through shared words.
- Packaged goods: Open Food Facts, a free, crowd-sourced database, queried online one product at a time. It is mostly label-based, so micronutrients are sparse. Its licence (ODbL, which requires databases built on it to be shared on the same terms) is a risk for a bundled or shared copy in a commercial app, so only the user's own products are stored, on the device. This needs a proper look before any business.

## Localization

People log food in their native language, so localization is built in from the first version.

- v1 languages: Swedish and English, switchable in the app. The default follows the device language.
- Adding a language must be trivial. It should mean adding one translation file for the interface plus translated food names, with no code changes. Machine translation is good enough to produce both.
- Interface text: every user-visible string lives in per-language resource files from the start, never hard-coded. Numbers, dates and units are formatted by locale.
- Carbohydrate display follows the region, not the language: available carbohydrate (the Nordic and EU way) or total carbohydrate including fibre (the American way). The default comes from the phone's region and the user can change it. Only the displayed carbohydrate changes; stored values and calories stay the same.
- Linking names to foods: the matcher makes a short list per name and the model picks from it, in one call per meal (tested 2026-11-25 on real breakdowns and about 250 further names, total $0.074). It chose better than word rules alone: salmon rather than pink salmon, 25% dressing rather than 0%, fried rather than boiled onion. It costs about $0.0006 per dish and takes 1-2 seconds, sometimes more. Giving the model the whole food list instead cost about 15 times as much ($0.0095 per dish) and was worse: it misread positions (cream became corn flakes, garlic became Weetabix). Some links are still only near, and a few names find nothing; those are shown for the user to choose.
- Other ways of linking were compared with the current one on 2026-11-29, about $0.16 in all. Names went in meal-sized batches of ten: a hard set of 164 names (120 Swedish, 44 English: unusual cuts, cheeses, spices, many breads) and an everyday set of 85 (60 Swedish, 25 English), written afterwards so no method was shaped on it. A separate model (Claude Sonnet) judged every answer without knowing which method gave it; a link is acceptable when it is the same kind of food in the same state, within about 25% in energy, and no food linked counts as wrong. Embeddings are lists of numbers that place texts with similar meaning close together, so "wholemeal" finds "wholegrain" though no word is shared.

  | Method | Hard set acceptable | Everyday set acceptable | Cost per meal | Time per meal |
  |---|---|---|---|---|
  | A. Current: word matcher's short list, model picks | 139 of 164 | 82 of 85 | $0.0011 | 2.2 s |
  | B. Food group first: model picks 1-2 of the 120 food groups, then a food from their whole lists (266 per meal) | 132 | - | $0.0020 | 2.4 s |
  | C. Embedding list: 13 nearest foods by meaning (OpenAI text-embedding-3-small) | 139 | - | $0.0012 | 2.7 s |
  | D. Both lists combined (about 19 foods per name) | 144 | 81 | $0.0013 | 2.8 s |
  | E. Describe, then pick with numbers: the model first gives a plain name and its own kcal estimate, the list fuses both searches on both names, and each option shows its food group and kcal | 138 | 80 | $0.0017 | 4.0 s |

  - None is better across the board, and the differences are within the judging's own uncertainty: two judges (Sonnet, and earlier the agent) disagreed on 20 of 281 answers, 7%, while the methods differ by 3% at most.
  - On everyday foods every method links about 95% acceptably. The errors gather in names the database lacks (tamarind paste, chili flakes, black pepper, fried chanterelles), names whose state is unsaid (couscous and bulgur, dry or cooked) and specific cheeses and creams.
  - Each change trades errors rather than removing them. D's longer list brought back a wheat tortilla for "vit toast". E's energy figures led it to pick foods close in energy but of another kind (boiled mussels became crayfish, hummus became beetroot hummus), and its first call adds about 2 seconds. B gave up on long lists, as the whole-database list did.
  - So the current way stays. What makes linking robust is what happens after a miss: falling back to the model's own nutrition estimate when nothing fits, instead of no food, and remembering a user's correction for that name, so each error happens once.
  - Embedding the database once cost $0.002. Qwen3 Embedding 8B took 9-15 seconds per request and found worse lists. The scripts, the judge's sheet and its verdicts are in tools/model-bench/.cache/linkcmp/ (not committed).
  - Retested after USDA joined and its twins were hidden (2026-11-29, about $0.06). The current way, run twice, scored 148 and 148 of 164 on the hard set and 83 and 83 of 85 on the everyday set; adding the 13 nearest foods by meaning (method D) scored 152 and 84. The gain is mostly toast and bread names. Its costs: about 0.7 s more per meal (3.1 s against 2.4 s), $0.0013 per meal against $0.0011, a vector per food on the phone (about 2 MB per language if cut to 256 numbers, untested at that size), and code for searching them. Not adopted for now: on everyday food it changes about one item in 85, a remembered correction already makes each miss happen once, and the misses that remain are mostly unsaid state (bulgur, couscous) and dishes, which a better list does not fix. Worth revisiting if real logging shows misses from foods missing in the list.
- Jev (TypeSafe's decision model, which picks from given options instead of writing text) was tried for the linking call and not adopted (2026-11-25, 110 fresh names in 11 meals, about $0.013). It answered in 0.2 seconds against 1.9 for Gemini Flash Lite and cost a fifth ($0.00016 against $0.00082 per meal of ten names). It chose the same food for 93 names. Of the 17 others, judged without knowing which model chose what, Gemini was better in 7, Jev in 1 and 9 were ties; some were large (feta as hard cheese). Five of Jev's choices changed on a repeat, and it cannot give a plainer name when nothing fits. Passing only its unsure answers on to Gemini would still mean a Gemini call in most meals, since a meal of ten names nearly always has an unsure one. The saving is about 20-25 cents a month for a heavy logger, so it is worth another look only if the wait for linking turns out to bother.
- Food names: each food record holds a name per language. Sources provide what they have: Livsmedelsverket gives Swedish and English, USDA gives English. Missing names are machine-translated once, stored and corrected over time, never translated live on each lookup.
- Model calls: the prompt tells the model the user's language, so item and recipe names come back in that language. They are matched against food names in that same language.
- User-entered names (renamed items, personal recipes) are kept as typed, in whatever language the user wrote them.
- Machine translation always gets context, because sloppy translations come from not knowing which sense of a word is meant:
  - Every interface string has a context note beside it in the source file: where it appears, what it refers to, tone, length limit and what any placeholders stand for. The note is required, and a check fails on a string without one.
  - Food names are translated with what the source knows about the food: its category, scientific name and description (Livsmedelsverket provides these).
  - A shared glossary fixes the translation of recurring terms (e.g. portion, maintenance, goal) so they stay consistent across the app.
  - The translation step sends the note, the glossary and the string together, never the bare string.
- Every translated interface string is reviewed by a stronger model than the one that wrote it (Claude Sonnet), against its English, note and glossary, for spelling, grammar, natural wording, meaning, glossary terms and length. A string that has changed since its last review fails the test suite, so none reaches a commit unreviewed. The first review (2026-12-07, $0.36 for 354 strings) corrected 22: mostly glossary terms that had drifted ("mål" for the daily target, "komplett" for a complete day) and strings over their length limit.

## Calibration loop

- Input: logged intake (app-estimated kcal) and weight entries over time.
- Smooth weight into a trend line and compare it with intake over a rolling window to infer the user's effective maintenance level in app-units: kcal as the app estimates them, which may be consistently off from true kcal. Calibrating in app-units cancels that consistent error out.
- The goal is a target rate of weight change applied as an offset to effective maintenance.
- Goal selector: a slider that snaps to a grid in kg/week, including 0 (maintain). Initial grid: -1.0 to +0.5 in 0.25 steps (to be confirmed).
- Guardrails: a cap on rate of loss, a minimum calorie floor, conservative defaults. This is not a medical app, and aggressive targets are not the easy path.
- Method: a Kalman filter (a running estimate that weighs each new observation by how certain it is) over trend weight, maintenance, and the unknown extra eaten on days that are not complete. The formula's estimate is the starting point, so the blend toward the data needs no separate rule. The weigh-in scatter adapts to the person's own weigh-ins; the other noise settings are fixed and documented in architecture.md, with what the sensitivity sweep shows about each. Simulated people with known maintenance check that it finds the truth and is right about its own uncertainty, including when the person's noise is larger than the filter assumes.
- Calibration starts from bias-corrected intake (see Models), so it only has to absorb what the benchmark could not measure: the user's own food, portions and habits.

### Profile and starting estimate

- Before any data exists, maintenance comes from a standard formula: sex, age, height and weight, times an activity factor. The profile only matters for this starting guess; calibration takes over as data comes in, blending from the formula toward the measured value as the measurement gets more precise.
- Activity is entered in the user's own words, e.g. "about 10k steps a day, no regular hard exercise" or "cycle 20 minutes to work, gym twice a week". A model call turns the text into structured fields (steps per day, exercise sessions with type and duration), which the user sees and can correct, and a fixed formula turns those fields into the activity factor. The model only reads the text; the arithmetic stays deterministic and testable. Reading steps directly from the phone's health data is a possible later addition.

### Weekly budget

- The user steers by a weekly calorie total: daily target × 7. The week starts on Friday by default and the start day is a setting, so the social days come first and the rest of the week shares the job of compensating for them.
- The plain daily target is fixed for the week, and calibration moves it from one week to the next. A goal starts, or changes, at a week start: applied mid-week it would judge the days already eaten by the new target and squeeze the rest.
- Today's target adapts: what is left of the week's budget divided by the days left, including today. Eating more early in the week lowers the remaining days' targets; eating less raises them, to at most 30% above the plain target (provisional).
- When adapting, a past day that is not complete counts as at least the plain target. Otherwise a day with nothing logged would look like a fast and raise every later target.
- The adapted daily target never goes below the calorie floor. When the rest of the week cannot absorb an overshoot above the floor, the week ends over budget and the next week starts fresh: no debt is carried over, since compensating across weeks invites a spiral of ever-stricter days. Calibration still sees every calorie, so the weight trend is not fooled.
- The home screen shows two things: today's intake against today's target, and the week's intake against the weekly budget with what is left per day after today, counting today as ending at its target or at what is already logged, whichever is more. Counting today as ending at what is logged would show a morning with only breakfast logged as leaving the later days more than today's target, so the two lines would seem to disagree. Neither is judged by time of day, since meal timing varies and an afternoon with little logged is not a problem.
- With the week it shows the average logged per day so far against the plain daily target, over the days before today that have anything logged: a day with nothing logged is almost always forgotten, and counting it as zero would make the week look lighter than it was. During the baseline the same average shows next to the formula's estimate.

### Baseline period

- The first two weeks, up to the next week start, are for eating normally and logging everything, with the formula's estimate shown for reference and no goal applied. Intake near maintenance avoids the water and glycogen swings of the first weeks of a large deficit or surplus, which would otherwise be read as fat gained or lost, and it builds the logging habit before the user starts steering by it.
- The same swing happens after any large change in intake, such as starting a deficit after the baseline, so the calibration down-weights the weight trend for about ten days after the daily intake changes by more than a few hundred kcal.

### When a day starts and ends

- A day runs from its switch time to the next one and carries the calendar date on which the user wakes up, so a late night still belongs to the day before. The switch time is a setting, 04:00 by default: late enough for most late nights to have ended, and early enough for almost any breakfast to land on the new day. Someone who works nights can move it to whenever they sleep.
- A fixed time is occasionally wrong, so a meal can be moved to the day before or after. For a meal logged within two hours of the switch time, the review screen shows which day it goes to and switches it with one tap. The app does not guess from gaps in eating, since a day boundary that moves by itself is hard to follow.
- Each meal stores its day (a date) as well as its time, set from the phone's local time when it is logged. Changing the switch time or travelling to another time zone therefore never moves meals already logged.
- Weeks follow the same rule: a week that starts on Friday starts at Friday's switch time, so Thursday's late night counts towards the week that is ending.
- A morning weigh-in belongs to the day that has just started, and reflects what was eaten up to the day before.
- A day can be ticked as complete from its evening onwards, with no deadline. The morning after, the app offers to tick the day before if it is still unchecked.

### Day completion

- Each day has a checkbox, "everything I ate and drank is logged", unchecked until the user ticks it. Only a checked day's total counts as that day's intake in the calibration. The rule is opt-in: silence never counts as a complete day.
- **Filling gaps.** What was missed is logged the way anything is, from the day it belongs to: browse back to that day and take or choose a photo, scan, or write. Words work as well as photos (see Core user flow): the user writes amounts in whatever unit they judge best ("1 apple and one small standard Snickers").
- Amounts are handled as in any meal (Core user flow): a stated weight is taken as given, a judged one learns from the user's corrections.
- Every item records when it was logged (as it was eaten, or filled in afterwards for an earlier day), whatever its input. A day can therefore be told apart later as logged as it happened, completed afterwards, or not complete. What is filled in afterwards is probably less accurate, because memory is, whether it is told in words or photos, and the calibration may give those days less weight once there is data to judge by.
- **An unchecked day is unknown, not absent.** The weight trend includes what was eaten on it, so the calibration cannot just skip it: that would assume the user ate as on a typical logged day, and days with poor logging are often the bigger ones. Its intake is estimated from the user's checked days, with a wide uncertainty that is never below what was logged, and the more such days a period has, the less the calibration learns from it.
- The weekly budget counts whatever is logged on every day, checked or not. Calorie figures everywhere mean what has been logged, stated as plain numbers without "at least" or similar qualifiers. An item without a food shows that on its own row.
- **Reward.** The app shows progress for completed days. A day completed by filling gaps counts as much as one logged in full, and an honest "not complete" costs nothing already earned, since the reward must never make it attractive to tick the box untruthfully.

### Week in review

- Once a week has ended, the home screen shows it in a "Last week" card: average logged kcal a day against that week's target, and how many days were complete. It opens the week in review, which can step back through earlier weeks.
- The review has three parts. Calories: the average, the target (none during the baseline), days logged and complete, and the change in trend weight. Nutrients, each against the Nordic Nutrition Recommendations 2023 (NNR2023, which Sweden has adopted as its official recommendations): protein, fat, carbohydrate and free sugars as a share of energy, fibre and salt in grams a day; saturated, monounsaturated and polyunsaturated fat and omega-3 as a share of energy; and 10 vitamins (A, D, E, thiamin, riboflavin, niacin, B6, folate, B12, C) and 8 minerals (calcium, phosphorus, potassium, magnesium, iron, zinc, iodine, selenium) in amounts a day. Energy nutrients and fats are marked low, within or high against their range. A vitamin or mineral is judged against two levels: the recommended intake (RI), which covers nearly everyone, and the average requirement (AR), what half of people need. Under AR is "too little", between the two "a little low", from RI "enough", and above the upper safe limit (UL), where there is one, "too much". Both levels depend on sex and age (iron for women to 50 is 15 mg, assuming they menstruate, and 8 mg from 51); with no sex given, the mean of women's and men's. The numbers are from food only: supplements are not logged, which the screen says. Amino acids are not covered: neither food database lists them, and protein at 10-20% of energy from a varied diet covers them. Advice: one to three things that went well, one to three concrete changes worth trying, the one with the biggest health gain first, and then, nutrient by nutrient, a fix for each nutrient that is too little or too much (and for those a little low when there are three or fewer bigger ones): what to eat more or less of, in portions with grams and how often, with foods that are rich sources of every nutrient the fix names. One fix may cover several nutrients (fatty fish twice a week: vitamin D, omega-3, selenium). For too much, the fix starts from the foods it mostly came from that week, which the nutrient's row also shows.
- Nutrients are averaged over complete days only, since a half-logged day makes every nutrient look low, and only with at least three of them. NNR's values are meant as an average over a longer period, such as a week. A nutrient is left out when foods with no value for it make up more than a fifth of the energy, and the screen lists what was left out; otherwise the foods without a value are taken to be like the rest. Open Food Facts products seldom list vitamins, so a week heavy on products shows fewer of them; niacin is known only for Livsmedelsverket's foods.
- Reference values come from Livsmedelsverket's summary "Referensvärden för energi och näringsämnen" of NNR2023 (tables 4, 5 and 7-16), read 2026-12-04: [PDF](https://www.livsmedelsverket.se/globalassets/publikationsdatabas/broschyrer-foldrar/slutleverans_nordiska-naringsrekommendationer-2023.pdf). Protein is 10-20% of energy for all adults; fibre at least 3 g per MJ.
- Code works out the numbers. A model writes the advice from them and from the week's foods with their grams, since judging a food list against the food-based advice (vegetables and fruit, whole grain, fish, red and processed meat) is a judgement of meaning. It is calm and practical, never moralising, makes no medical claims, and leaves calories and weight to the rest of the app.
- The advice is written once, when the review is first opened, and stored. If a meal of that week changes so that what the model saw changes, the stored advice shows as out of date with a button to write it again. Tested 2026-12-03 on a made-up week of Swedish everyday food: specific, sensible advice in Swedish, $0.0006 and 2.4 s per review. With vitamins and minerals added (2026-12-04, the same week, 14 of them low or a little low), it went for the cause, more vegetables, fruit, whole grain and fish, rather than listing nutrients, at $0.0009 and 2.3 s. With the fixes added the same day ($0.0042 for two runs): the first run left some fixes without amounts and named poor sources (grains for selenium and B12, low-fat dairy for low calcium); after the prompt demanded amounts, frequency and rich sources, all eight fixes had them (salmon or mackerel 125 g twice a week for vitamin D, omega-3 and selenium; an extra glass of milk or quark a day for calcium and B12), at $0.0021 and 3.6 s per review.

### Weighing

- Recommended: weigh daily, in the morning after the toilet and before eating or drinking. The user decides; the app uses whatever entries it gets, at any frequency and with gaps.
- What calibration needs, frankly: day-to-day weight scatters by roughly 0.5-1 kg around the trend (water, salt, gut content), so the trend needs many points over several weeks before it says much. The table shows how precisely the weight trend alone pins maintenance, as one standard error in kcal/day (the true value is within about twice that, 19 times in 20). With two weeks of daily weigh-ins it is still about as uncertain as the formula's estimate (a formula is typically within about 10%, a couple of hundred kcal), which is why calibration blends rather than switches. Three weigh-ins a week is the practical minimum; once a week works but takes about twice as long.
- Complete logging matters more than frequent weighing: a missed snack makes maintenance look lower than it is, and nothing in the weight trend can reveal it. Day completion, below, is how the app knows.

| Schedule          | Days | Weigh-ins/week | Scatter (kg) | kcal per kg | Weigh-ins | Uncertainty (kcal/day) |
| ----------------- | ---- | -------------- | ------------ | ----------- | --------- | ---------------------- |
| Daily, 2 weeks    | 14   | 7              | 0.7          | 7700        | 14        | 357.35                 |
| Daily, 4 weeks    | 28   | 7              | 0.7          | 7700        | 28        | 126.10                 |
| 3 a week, 4 weeks | 28   | 3              | 0.7          | 7700        | 12        | 183.63                 |
| 3 a week, 6 weeks | 42   | 3              | 0.7          | 7700        | 18        | 101.53                 |
| Weekly, 4 weeks   | 28   | 1              | 0.7          | 7700        | 4         | 267.83                 |
| Weekly, 8 weeks   | 56   | 1              | 0.7          | 7700        | 8         | 105.85                 |

<!-- FORMULAS:
Weigh-ins = round(`Days` * `Weigh-ins/week` / 7)
Uncertainty (kcal/day) = `Scatter (kg)` * `kcal per kg` / ((((`Days` - 1) / (`Weigh-ins` - 1)) ** 2 * `Weigh-ins` * (`Weigh-ins` ** 2 - 1) / 12) ** 0.5)
-->

The weigh-ins are assumed evenly spread over the period; the uncertainty is the standard error of a straight-line fit through them, turned into kcal/day at the energy content of a kilogram of body mass. Scatter of 0.7 kg is a middle value; a user whose weight swings more needs proportionally more data.

## Context hints for the model

- The app assumes what a person who knows the user's habits would. Every request, photo or words, carries what the user usually has: each item logged in at least two meals over the last 60 days, most often first, at most 50, with its usual amount (for food counted in pieces, the weight of one piece and the usual number of pieces), how many times, and the words the user wrote for those meals. A name means the one form the user always has ("pepparkaka", when the only gingerbread they log is Annas Pepparkakor, is Annas), and words written before mean what they meant then ("julkalendergodis" is the licorice ball and the praline it was each time). Words that name another brand, maker or kind win ("pepparkaka från Ikea", "hembakad"). A food in the photo that matches an item on the list is that item, with the weight judged from the photo. A match is copied as it was logged, its exact product or food included, rather than looked up again.
- So that words keep their meaning, each meal stores the user's words for good; photos are still deleted after 48 hours. Meals logged before 2026-12-05 have no words, so their habits count only by item.
- Tested 2026-12-05 on a made-up history of ten usual items ($0.0071): "julkalendergodis" gave the licorice ball and the praline, "pepparkaka" Annas, "tre pepparkakor" three Annas at 27 g, "gröt" the usual porridge with lingonberry jam, "två Riesen" two Storck Riesen, and "en kanelbulle", never logged before, a plain estimate. "pepparkaka från Ikea" was first copied as Annas; after the rule on other brands, it and "hembakad pepparkaka" were not. Without stored words, "julkalendergodis" gave only the praline.
- Text, not photos or embeddings: revisit those only if the text list proves insufficient.
- Words can refer back to an earlier meal ("en till skorpa", "två till", "samma lunch som igår"). With any words, the last week's meals (at most 12, each with the words written for it) go with the request, and an item the words mean is copied as it was logged, with what was on or in it (the rusk's butter and cheese) and nothing else from that meal unless the words say so. The amount is the earlier one times how many now. Tested 2026-11-27 on five sentences and then the rusk sentences three times each (about $0.012): after two prompt fixes all were right, including "en till skorpa" with butter and cheese and "en skorpa med bara smör" without the cheese.

## Models

- A vision-language model behind a provider-agnostic interface. The model ID is configuration, not code.
- Start with a cheap model that is good enough at food recognition and portion estimation, chosen by benchmarking candidate models through OpenRouter on a public dataset of food photos with weighed ground truth. Public data gives reliable weights and a repeatable test; the owner's own plates would not, since weighing every meal is exactly the effort the app exists to avoid.
- Because calibration absorbs a consistent bias, the benchmark scores consistency (the same dish estimated alike across photos) alongside accuracy and cost.
- Per-model correction: the benchmark measures each model's systematic over- or underestimate of portion weight, and the app multiplies that model's gram estimates by the inverse before showing them. Without it, the first weeks before calibration has data would carry an error we already know about. The correction applies to grams, because weight is what the model estimates; calories then follow from the food database. It is stored with the model's configuration, so switching models switches the factor. If the benchmark shows the bias depends on portion size (small portions overestimated, large ones underestimated, or the reverse), the correction becomes a simple curve over size instead of one factor. Both the model's raw estimate and the corrected value are logged, so the correction can be re-derived later.
- Remembering amounts: a food the user has corrected before gets their own factor in place of the general one, from what they logged against the model's raw estimate the last five times it judged that food's weight with the same model, from a photo or from words alike. It is pulled toward the general factor (1 for a weight judged from words), so one correction moves the estimate halfway and several most of the way. It scales with what was seen or said rather than repeating a usual portion, so the number of pieces still counts. Stated amounts and package sizes are left alone; a loose piece of a known product learns like any food.
- Dataset: Nutrition5k (Google Research, CC BY 4.0). It has about 5,000 real cafeteria plates with every ingredient weighed, an overhead photo, and four side-camera videos of each plate, which give several views of the same dish for the consistency score. It is US cafeteria food, so it says little about Nordic dishes specifically. No public dataset of weighed Nordic plates was found.
- Chosen model: Google Gemini 3.1 Flash Lite (`google/gemini-3.1-flash-lite` on OpenRouter), with gram estimates multiplied by 1.12. In the benchmark (2026-11-24, 12 models, 80 Nutrition5k dishes, results in [tools/model-bench/bench/results.md](tools/model-bench/bench/results.md)) it had the lowest calorie error per meal (29.6%), was among the most consistent across views of the same plate, never failed, answered in 1.7 s and costs about $0.55 per 1,000 photos. It underestimates portion weight by about 11% at every portion size, so one factor corrects it; that cuts the average error in a week's calorie total from 12.0% to 7.6%, and in a year's from 11.3% to 3.7%. The bias left in the long run is estimated at -0.9%, with a 90% range of -8% to +7%: these figures include the uncertainty of the factor, but not how well it carries over from the benchmark's cafeteria dishes to the user's own food. Pricier models were no better: Gemini 3.8 Flash costs five times as much and scored slightly worse, Claude Sonnet 5.5 ten times as much and ranked ninth on calories.
- Fallback if it is retired: Gemini 3.5 Flash Lite (`google/gemini-3.5-flash-lite`), 34% per-meal calorie error, correction ×1.19.
- The app tells the user which model is in use and may later offer a few options.
- Bring-your-own-key (BYOK) is permanent: users can supply their own key (e.g. OpenRouter) and call the model directly from the device, so photos never touch our servers. The key lives in secure device storage.

## Cost guardrails

- Two modes of reaching the model. In BYOK mode the app calls the provider directly with the user's key. In hosted mode the app calls our hosted proxy, which holds our provider key and forwards the request.
- Our provider keys never ship in the app. The only key on the device is a user's own BYOK key.
- The hosted proxy is a thin Supabase edge function that enforces a per-user daily quota, a global daily spend cap with kill-switch, and invite-only signups initially.
- A provider-side hard limit as a backstop (e.g. a prepaid credit ceiling).
- Build order: BYOK first, hosted proxy second.

### Model cost per user

What the chosen model costs for one person who logs everything they eat. Each photo gets one recognition call, which reads the image and returns the foods with grams. Each mixed dish in it (a stew, a sandwich, a latte) gets one more call, a breakdown, which is text only and lists the dish's ingredients. The model charges per token (a chunk of text or image, read as input or written as output), at the per-million-token prices below. Those prices were derived from the 160 billed calls of the model benchmark (2026-11-24), so they change when the provider's prices do.

Assumptions, leaning towards more photos and more tokens:

- **Heavy logger:**
  - 3 main meals a day, with 1.3 photos each for second helpings and side plates.
  - 4 snacks from grazing, and 3 caloric drinks.
  - 15% extra photos for retakes and failed shots.
  - About one mixed dish per meal photo, one snack in five, and one drink in three.
- **Light logger:** 3 meals, 1 snack and 1 drink a day, with few retakes.
- **Photo tokens in:** 1,530 per photo as measured in the benchmark, prompt included, plus 150 in the heavy case for the context hints. Gemini charges a fixed number of tokens per image whatever its size: the benchmark's 1920×1080 side frames cost the same as its 640×480 overhead photos. So photo size does not change the cost. The app sends photos at 640 pixels on the long side, the size the benchmark and its gram correction were measured at. Resolution does not change the estimates either: the same 80 side-view frames sent at 640 and at 1920 pixels got the same grams (median ratio 1.00) and the same calorie error (46.8% against 46.7%).
- **Tokens out:** 150 per answer. The benchmark averaged 110 for recognition and peaked at 276.
- **Breakdown tokens:** estimated, since the benchmark did not run breakdowns.
- **Not in the table:** the linking call, about $0.0006 per meal on top, measured 2026-11-25.
- **Fee:** OpenRouter's fee on buying credits, taken as about 5.5% (×1.055).

Column abbreviations:

- **Photos/meal:** photos per main meal.
- **Retakes:** the multiplier on all photos.
- **Mixed/…:** breakdowns per photo of that kind.
- **Photo/Dish tokens:** the recognition call and the breakdown call.
- **$/M in, $/M out:** US dollars per million input and output tokens.
- **$/1k:** US dollars per 1,000 calls.

| Scenario     | Meals | Photos/meal | Snacks | Drinks | Retakes | Mixed/meal | Mixed/snack | Mixed/drink | Photo tokens in | Photo tokens out | Dish tokens in | Dish tokens out | $/M in | $/M out | Fee   | Photos/day | Breakdowns/day | $/1k photos | $/1k breakdowns | $/month | $/year |
| ------------ | ----- | ----------- | ------ | ------ | ------- | ---------- | ----------- | ----------- | --------------- | ---------------- | -------------- | --------------- | ------ | ------- | ----- | ---------- | -------------- | ----------- | --------------- | ------- | ------ |
| Heavy logger | 3     | 1.3         | 4      | 3      | 1.15    | 1          | 0.2         | 0.3         | 1680            | 150              | 350            | 150             | 0.25   | 1.5     | 1.055 | 12.54      | 6.44           | 0.65        | 0.31            | 0.32    | 3.89   |
| Light logger | 3     | 1           | 1      | 1      | 1.05    | 1          | 0.2         | 0.3         | 1680            | 110              | 350            | 150             | 0.25   | 1.5     | 1.055 | 5.25       | 3.68           | 0.58        | 0.31            | 0.14    | 1.62   |

<!-- FORMULAS:
Photos/day = (`Meals` * `Photos/meal` + `Snacks` + `Drinks`) * `Retakes`
Breakdowns/day = (`Meals` * `Photos/meal` * `Mixed/meal` + `Snacks` * `Mixed/snack` + `Drinks` * `Mixed/drink`) * `Retakes`
$/1k photos = (`Photo tokens in` * `$/M in` + `Photo tokens out` * `$/M out`) / 1000
$/1k breakdowns = (`Dish tokens in` * `$/M in` + `Dish tokens out` * `$/M out`) / 1000
$/month = (`Photos/day` * `$/1k photos` + `Breakdowns/day` * `$/1k breakdowns`) / 1000 * 30.4 * `Fee`
$/year = `$/month` * 12
-->

The model's cost is well under a dollar a month even for a heavy logger. It matters for the hosted mode at scale, and as the basis for sizing the per-user daily quota, not for a single user.

## Monetization readiness

- Every model call writes to a usage ledger and checks an entitlement, i.e. what the user is allowed to use (free/BYOK now, paid quota later).
- Supabase anonymous auth now (a user gets an account without signing up), upgradable to real accounts without losing data.
- Billing (Google Play Billing / RevenueCat) is deferred until there is demand.
- Check the licenses of the food database and other data sources for commercial-use terms before relying on them.

## Architecture

- Client: React Native + TypeScript via Expo (Expo Go for testing, a dev build when native modules require it). Android first, code kept platform-independent.
- Core logic (nutrient math, recipe resolution, calibration) in a pure TypeScript package with no platform dependencies, with unit tests.
- Local-first storage: on-device SQLite, with stable IDs and timestamps on all records so sync can be added later without schema migration.
- Backend, minimal: Supabase free tier for the proxy and auth only. Free-tier projects can pause when inactive.
- Interfaces for the vision model provider, the nutrition database and recipe decomposition, all swappable.
- A dish's breakdown should be close to the average of popular recipes online. The model's own knowledge is taken as a practical stand-in for that, so the database's own dishes are not used, neither as references nor as a version to switch to. Giving similar ones to the model as references for the breakdown was tried on 2026-11-25 and dropped: the average distance in kcal per 100 g from the Food Agency's version went from 25% to 19% on six Swedish dishes, but from 27% to 30% on 13 others picked automatically (some against a poor counterpart), and a repeat of an identical request differed by more than that. The model does not balance ingredients to a target. The versions also differ for real reasons (a gratin with milk or with cream), so the distance is not all error.
- Localization through a standard i18n library, with per-language resource files and the language as a setting. No language is assumed in core logic or storage.

## Privacy

- Photos go only to the chosen model. On the phone they are kept in the app's private cache for 48 hours after the meal is saved, outside backups, and deleted with the meal or at the first start of the app after that.
- BYOK lets sensitive users keep photos off our infrastructure.
- Health data (weight, intake) is local-first and deletable.

## Export

Settings has an export of the user's own data, for looking at it elsewhere (a spreadsheet, a script): a CSV file shared through the phone's share menu, with one row per day from the first logged meal or weigh-in to today, gaps included. Each row has the day's calories and nutrients as logged, whether the day is marked complete (on other days the calories are only a lower bound), the day's weigh-in (the first one before eating, else the first) and the weight trend the calibration computes. The file is data rather than interface text: fixed English column names, a decimal point and ISO dates in every language. Photos are not included.

Settings also has a full backup and restore, so that a phone that is lost, reset or replaced does not take the user's history with it. Saving a backup writes everything the user has logged (meals, recipes, products, weigh-ins, week targets and reviews, settings) to one file and opens the share menu, so it can be kept in Drive, sent by email and so on. Restoring picks such a file, asks for confirmation, and replaces everything on the phone with it: the two are not merged. A backup from an older version of the app is brought up to date as it is restored; one from a newer version is refused, with a request to update the app first, and a file that is not a backup is refused as such. A failed restore changes nothing. The API key and photos are not in a backup: the key is entered again on a new phone, and photos are kept only for 48 hours anyway.

The last line of Settings says which code the app runs: the app version and either "as installed", the downloaded over-the-air update it runs (the start of its id, as the Expo dashboard shows it, and when it was published), or "development" when it runs from the developer's computer. It is how a tester confirms that an update has arrived.
- GDPR applies from day one for any hosted data.

## Out of scope for v1

Languages beyond Swedish and English, social features, cloud sync, photo storage or similarity search, billing, iOS release.

## Open questions

- Exact goal grid, calorie floor and activity values. Provisional: the grid above, at most 1% of body weight lost per week, no loss for minors or below a BMI (weight in kg over height in metres squared) of 18.5, floors of 1,200 (female), 1,500 (male) and 1,350 (unspecified) kcal a day.
- What form the progress for completed days takes.
- Weight entry UX: the screen for entering weight and showing the trend.
- How far the adapted daily target may rise when the user has eaten little early in the week. Provisional: 30% above the plain target.
- Recipe cache (saved decompositions of composite dishes, so the same dish needs no new model call): shared across users (needs care) or per-user only.
