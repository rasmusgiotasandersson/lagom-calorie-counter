# Architecture

This document maps the code: where each part lives, how the parts fit together, and why they are shaped this way. [spec.md](spec.md) says what the app does; this says how it is built. It is updated in the same commit as any change to the structure, so it always describes the code as it is.

## The repo at a glance

```
simple-calorie-counter/
├── apps/
│   └── mobile/              The phone app (Expo, React Native, TypeScript)
│       ├── src/app/         Screens; each file is a route (Expo Router)
│       │   ├── _layout.tsx  Navigation stack, data provider, saved language
│       │   ├── index.tsx    Today: totals, today's meals, take or choose a photo
│       │   ├── review.tsx   Photo and/or words, then editing the suggestion before saving; also filling in an earlier day
│       │   ├── meal/[id].tsx A saved meal: edit or delete
│       │   ├── leftovers.tsx What was left of a meal: shares by hand or from a photo
│       │   ├── scan.tsx     Scanning a barcode
│       │   ├── profile.tsx  Profile, activity in words, goal
│       │   ├── weight.tsx   Weigh-ins, trend chart, what calibration knows
│       │   ├── week/[start].tsx Week in review: calories, nutrients against the Nordic recommendations, the model's advice
│       │   └── settings.tsx Language, day switch, week start, OpenRouter key, model in use, data credits
│       ├── src/components/  Reusable views: MealEditor, SaveBar, Toast, FoodPicker, Button, theme (light/dark)
│       ├── src/features/    Screen logic without React Native: editing reducer, totals, error mapping, photo handoff, export
│       ├── src/data/        Storage, behind contract.ts
│       │   ├── contract.ts  What screens may ask of storage (AppData, Secrets)
│       │   ├── sqlite.ts    AppData over user.db; foods.ts: food search over foods.db
│       │   ├── db.ts        A small Db interface with an expo-sqlite adapter (and a Node one for tests)
│       │   ├── expo-sqlite.ts Opening both databases; installing and replacing foods.db; opening a backup
│       │   ├── backup.ts    Checking a backup of user.db and replacing the data with it
│       │   ├── secrets.ts   The OpenRouter key in the phone's secure storage
│       │   └── index.tsx    DataProvider, useData, useSecrets, useReopen
│       ├── src/i18n/        Interface text in every language
│       │   ├── source.ts    English strings, each with its required translator note
│       │   ├── locales/     One JSON file per translation (sv.json)
│       │   ├── locales.ts   The registry of supported languages
│       │   ├── glossary.json Fixed translations of recurring terms
│       │   ├── checks.ts    The rules (notes present, keys and placeholders match)
│       │   └── index.ts     Setup, language switching, locale-aware number and date formatting
│       └── assets/data/     foods.db, the bundled food database, and foods-version.json (both built by tools/food-import)
├── packages/
│   └── core/                Platform-independent logic, no React Native, no network, no disk
│       ├── src/nutrients.ts Nutrient catalog and vector math
│       ├── src/model.ts     Domain records: foods, recipes, meals, weight entries
│       ├── src/ports.ts     The swappable interfaces: vision model, food database, recipe decomposer
│       ├── src/resolve.ts   Turning logged items into nutrients
│       ├── src/suggest.ts   Turning a model's answer into editable items, with the gram correction
│       ├── src/amounts.ts   A food's own gram correction, learned from the user's earlier corrections
│       ├── src/match.ts     How alike two names are (products, search)
│       ├── src/food-match.ts  Which food a name means; food-words.ts holds its word lists
│       ├── src/suggest-meal.ts Photo → suggestion: recognize, correct, match, decompose
│       ├── src/storage/     SQLite schemas and migrations
│       └── test/            Unit tests (vitest)
│   └── providers/           Adapters that implement core's interfaces against outside services
│       ├── src/prompts.ts   The recognition and decomposition prompts and their JSON schemas
│       ├── src/openrouter.ts OpenRouter: VisionModel + RecipeDecomposer over one HTTP call each
│       └── src/models.ts    Model profiles: which model to use and its gram correction factor
├── tools/
│   └── food-import/         Build-time CLI: Livsmedelsverket's API and USDA's downloads → foods.db
│       ├── src/api.ts       Polite fetching: cache in .cache/, 4 requests at a time, retries
│       ├── src/map.ts       Pure mapping from API JSON to food rows (the part with tests)
│       ├── src/usda.ts      Pure mapping of USDA FoodData Central; translate-usda.ts makes the Swedish names
│       ├── src/find-twins.ts Which USDA foods repeat a Livsmedelsverket food, judged once by a model; twins.ts applies it
│       ├── data/usda-sv.json The cached Swedish names of USDA foods
│       ├── data/usda-twins.json The cached twin judgements
│       ├── src/db.ts        Writes foods.db atomically using core's schema
│       └── src/main.ts      The command
│   └── model-bench/         Benchmarks vision models through OpenRouter on Nutrition5k
│       ├── bench/models.json   The candidate models
│       ├── bench/manifest.json The sampled dishes and their weighed truth (seeded, reproducible)
│       ├── bench/results.md    The scored summary, once a run has happened
│       ├── bench/report/       The full technical report: charts (SVG), example photos, per-call and per-dish CSVs
│       └── src/             Pure logic (sampling, name matching, metrics, budget) apart from downloads and the CLI
├── spec.md, PROJECT.md      What and why (product)
├── architecture.md          How (this file)
└── .hemvist/, scratch/     Repo process tooling and working notes, not app code
```

The three top-level code folders separate code by **where it runs**:

| Folder | Runs | Depends on |
|---|---|---|
| `packages/core` | Anywhere: the phone, Node, tests | Nothing outside itself |
| `packages/providers` | The phone and Node (uses only `fetch`) | `core` |
| `apps/mobile` | On the phone | `core`, `providers`, Expo and React Native |
| `tools/*` | On a developer machine, at build time | `core`, Node |

Dependencies point only toward `core`, never out of it. That is what keeps core logic testable in milliseconds on a laptop and reusable if an iOS app, a web app or a server ever needs the same math.

## How a meal flows through the code

```
 Today ──camera or library──▶ capture.ts: shrink to 640 px JPEG, keep in memory only
   └────write instead (no photo)──▶ suggestFromRecall, then the same from step 2
                                   │
                                   ▼
 review.tsx: optional note ──▶ suggestMeal (core/suggest-meal.ts)
                 1. VisionModel.recognize ─────────── OpenRouter, your key
                 2. × gram correction (model profile)
                 3. composite dish ──▶ RecipeDecomposer ──▶ ingredient names
                 4. all names at once, linkFoods: a name chosen before ──▶ that food
                      the rest: matcher makes a short list ──▶ FoodLinker picks
                      food found ──────▶ linked; a dish's ingredients become a new recipe
                      none of its kind ▶ NutrientEstimator: the model's own estimate, a food of its own
                      no estimate ─────▶ left for you to choose (candidates shown)
                                   │
                                   ▼
 MealEditor: rename, grams, portion count (− / field / +), choose food, add, remove
     live total via resolveMeal (core/resolve.ts); an unresolved item counts as nothing until a food is chosen
                                   │
                                   ▼
 Save ──▶ AppData.saveMeal: meal + items + new recipes, one transaction, user.db
```

**Packages.** An item the model marks as a package skips the correction and the breakdown. `findProducts` (core/suggest-meal.ts) looks in the user's own products, then in `ProductSource`; `core/products.ts` holds the rules for ranking, sizes, plausibility and when a match is sure enough to link. Automatic linking demands word-for-word agreement because variants differ by one word and a whole can of calories (Coca-Cola, Coca-Cola Zero). When no product is sure by name (one extra word is enough: Karl Fazer Mjölkchoklad for Fazer's bar), the candidates go into the meal's single linking call, marked as a package, and the model picks the same product or none; it knows that brand words differ while Zero or lactose-free is another product. The pick sets the package size too, unless that is more than three times the weight the photo shows (`packageAmount` in core/products.ts): then the item is a loose piece of the product (a biscuit, logged once as the whole 375 g box when the recent-names hints named its brand), and the photo's corrected weight stands with the product's values. When it picks none it names the generic food, and when the call fails the matcher links what the recognition model called the item (`linkName` on the draft, the brand-free description rather than the product name, which alone can mislead: Risifrutti Jordgubb is not strawberries). So an item is never left without a food, which would count as zero, and the products stay offered. A chosen product is stored in `user.db` (`products` table) with the meal: a private copy, so old meals never change when the online database does, and the next time works offline. It remembers what the model called it (aliases), which is how the app's own product database grows. A product is turned into an ordinary `Food` (`productFood`), so totals, leftovers and saving needed no special case; `FoodsWithProducts` adds them to the bundled foods. The word matcher never offers products for plate food or recipe ingredients, so cherries on a plate never become a cherry yoghurt; only when no database food is an item does the linking look among products, and then the model picks one that is the food itself (see The model picks, the matcher guards). The package rules are a switch in the recognition request (`packages`), so the benchmark still measures the plain one. Photos are kept in two sizes in memory: 640 pixels for the recognition call, as benchmarked, and 1,600 for the label call, which `readPackage` makes only when there is one package with a label in view. `scan.tsx` (expo-camera, which Expo Go includes) finds a barcode among the user's products, then in `ProductSource`, and hands the result to `review.tsx` in memory, as photos are; a known product never touches the model.

**Filling in a day is the same screen.** The logging buttons work on whichever day Today shows: browsed back to an earlier day, they open `review.tsx` with that day given, and the meal counts toward it. There is no separate fill-in entry; it had become the same flow (words, optional photos, the same suggestion and editor) and was retired. Items logged for a day that has passed are marked as filled in afterwards (`via: 'recall'`), whether they came from words or a photo, so a day completed later can still be told apart from one logged as it happened (spec: Day completion). Everything else the model suggests is `via: 'live'`: `via` says when, never through which input. The two inputs still reach the model through two prompts (`recognize` with a photo and an optional note, `recall` with words and optional photos), since words alone have no photo to send; what comes back is the same, and core treats it the same.

**Edited dishes.** `core/recipe-edit.ts` scales a recipe to the plate and makes the user's version. The first edit creates a new recipe pointing at the original (`basedOnRecipeId`) instead of changing it, so other meals keep theirs, and that pointer is also how the app knows a recipe is the user's own (`AppData.ownRecipe`).

The note is asked for before the call rather than after, at the price of one extra tap (a photo waits on the compose screen until Estimate; it was sent on arrival from 2026-12-08 to 2026-12-14), so that one call sees both photo and words. The note adds its own rules to the prompt only when there is one; without it the request is exactly what the benchmark measured. The note also goes to the breakdown of mixed dishes. With words only, it goes to the model's `recall` prompt instead, which needs no photo.

**Recognizing again.** `MealSource` (features/rerecognize.ts) is what a meal was recognized from: photos, words, scanned barcode, and the user's corrections so far. After editing the words, the Update button under them runs `useRerecognition` (features/use-recognition.ts), which sends the same photos with the corrections as part of the note; the note already outranks the photo, so no new prompt was needed. `mergeRecognized` then decides item by item: what the user set by hand stays (`EditItem.touched`), the rest is replaced. Saving writes the source to `photo-cache.ts`, one file per meal in the app's cache folder with an expiry time, and not to `user.db`, so that photos never enter backups, exports or a later sync. It runs only on that tap, never on leaving a field: each run is a paid photo call and replaces the suggested items, so it should happen when the user asks for it and visibly. The button appears only when the text was changed, with Undo change beside it; Save with such a change asks whether to update first or save without, so a typed change is never dropped silently; choosing Update recognizes the meal again and then saves it (`useUpdateThenSave`, features/use-update-then-save.ts), once the new answer is in the editor, and saves nothing if the update fails or finds no food. The last answer stays usable if a run fails, and an answer with no food leaves the meal as it was.

**Renaming one item.** A renamed item is resolved alone (`useRenaming`, features/use-renaming.ts, over core's `suggestNamed`): the same path as a meal's items (remembered choices, matcher, linking model, breakdown of a dish, estimate), with the user's amount kept as stated. Nothing else in the meal changes, which is what editing one field means everywhere else in the editor; the whole meal is recognized again only from its text. Without a key the matcher links alone; if the lookup fails, the item keeps its old food and offers Find match.

**One editing rule.** Records the user logs (meals, leftovers, weigh-ins) have an explicit Save; settings and the profile save as they change (the profile on leaving a field, after checking it). On the meal and leftovers screens Save sits in `SaveBar`, fixed to the bottom with the total, so it never needs a scroll to find. `useDiscardGuard` (expo-router's `usePreventRemove`) asks before going back drops unsaved changes; a new meal counts as unsaved from its first photo or word. New and saved meals share one layout, including the day row with Move to the day before and after. Deleting a meal or a weigh-in happens at once with Undo in a `Toast` (a snackbar above all screens, so it outlives the screen that closed); deleting only sets `deleted_at`, so Undo clears it (`restoreMeal`, `restoreWeight`). The API key keeps its own Save button: it is a credential, entered once.

**Words that refer back.** With words ("en till skorpa", "samma lunch som igår"), `loadEarlier` (features/earlier.ts) sends the last week's meals, at most 12, with the request (`Earlier` in core/ports.ts). The meal being edited is left out, so its own words cannot refer to it. The prompt lists each meal under a letter and a time in plain words ("Meal B, today 08:05: B1 Kardemummaskorpa 25 g; B2 Bregott 5 g") and the model marks an item as a repeat of B1. Letters per meal and words for the day came from testing: with a running number and dates, the model pointed at the wrong item and took today's lunch for yesterday's. Core then copies the earlier item instead of linking its name again (`repeated` in suggest-meal.ts), so a repeat is exactly what was logged, with the model's amount (the earlier weight times how many now). A dish is copied as a new dish of its own, so editing one meal never changes the other. An earlier item that never had a food is looked up by its name like any other. Photos alone get no earlier meals, since only words can refer back. A week of meals is a few hundred tokens, a fraction of a cent.

**What the user usually has.** The same `Earlier` also carries `usual` (`UsualItem` in core/ports.ts), built by `usualOf` in features/earlier.ts from 60 days of meals: items grouped by their label, kept when in at least two meals, with the median of the last five amounts, the count, and up to three of the words the user wrote for those meals (`Meal.text`, a column on `meals`, saved from the meal's note so that it outlives the 48-hour photo cache). The prompt numbers them U1, U2 after the meals' letters and tells the model to read words and photos as someone who knows the habits would; a match is a repeat of that U item, so it reuses the copying above and gets the exact product or food rather than a new lookup. Code only gathers and counts; whether "pepparkaka" means Annas is the model's judgement, by the project rule on meaning. A repeat judged from a photo gets the photo correction and the learned amounts like any food; one from words keeps the model's amount. It replaced the bare list of the 20 latest names (`hints`, still in the ports, now sent empty), which gave names without what they meant. Up to 50 items are a few hundred tokens.

Only step 1, the breakdowns in step 3 and the choice in step 4 call a model. Everything after, except changing a text, is local and instant, so editing a portion or swapping a food recomputes without a network call or token cost. The picker's temporary files are deleted. Each model call's token use and cost go to the usage ledger as soon as it returns, so spending is recorded even if you abandon the meal.

**What is linked automatically.** An ingredient left out is as wrong as a wrong one, because the dish is then scaled up from the rest. So `food-match.ts` first asks what the food *is* (the noun of the name's first part: "nötkött, högrev" is nöt, "gul lök" is lök). A candidate that is that food is always linkable, and the other words (cut, preparation, fat content) pick among those candidates: a cut the database lacks becomes the animal's plain meat. A candidate that is another food is never linked, however many words agree. An item with no such candidate is left for the user, visibly, on its own row.

**The model picks, the matcher guards.** `linkFoods` (core/suggest-meal.ts) gives the model up to 13 foods per name from the matcher and lets it choose, since no word list knows that an almond flake is an almond. It is one call per meal, after the breakdowns, and only for names the words do not settle: a food named with exactly the same words, in any order. A name whose words only appear inside a longer food name is still asked, since one word more can make it another food (white bread: "Bread white w/o sugar gluten free e.g. ciabatta"). The pick must be the named food: another state, fat content or cut will do, and so will the generic food it is a variety of, but never a sibling (vörtbröd is not sött vetebröd), since a near miss counts as a sure link while the later steps can still find the real thing. If nothing on the list is the food, an item's name (not a recipe ingredient's, since a recipe holds only database foods) is looked up among products by `findProducts`, own then Open Food Facts, and the model picks one that is that food, any brand (`product: 'food'` in the `FoodLinker` request); the item keeps its own amount and offers the other products, like a package. Names with no product get a plainer name instead (manchego: hårdost; toast: vitt bröd) and a pick from that name's list. Both go in one more call for all such names. When the model answers that none is the food, that stands; the matcher's own best is used only when a call fails. The matcher vetoes only dry for cooked, which the words tell for certain. It used to veto a pick of another kind than its words suggested too, but on 130 test names that veto overruled the model 7 times and was wrong every time (white toast became toast with cheese and ham, sour cream became whipping cream, chicken heart became lamb heart), so it was dropped. If the call fails or there is no model, the matcher's own best is used, so linking never depends on the network. `FoodLinker` is a port like the others, and its answer is only a position in a list, so a wrong answer can never invent a nutrient value.

**Remembering amounts.** The benchmark's gram correction is one factor for every food, so a food the model keeps misjudging (palt, dense and round) stays wrong however often the user fixes it. `core/amounts.ts` gives such a food the user's own factor: for each item whose weight the model judged before, from a photo or from words, what they logged (the served grams, when leftovers were logged) divided by the model's raw estimate. The median of the last five with the same model is pulled toward the general factor as if that were one more observation, so one correction moves the estimate halfway and five most of the way, and a one-off (half a portion eaten, no leftovers logged) cannot take over. The pull is toward the prior the item would otherwise get: the photo correction for a photo, 1 for words. A ratio rather than a usual portion, so two palt one day and three the next still scale with what was seen or said. The same food is the one linked, by the user or the linking model, so code makes no judgement of meaning; a dish, which gets a new recipe each time, is known by the words of its name. A food is known only after linking, so plain foods are scaled then; a dish is scaled before its breakdown, so its recipe weighs what the item does. Stated amounts, package sizes and repeats of an earlier item are left alone; a package whose amount is still the photo's (a loose biscuit of a known brand) learns like any food. The app reads the last 90 days of meals for it (`loadPastAmounts` in features/use-recognition.ts), from the raw estimate each item keeps (`MealItem.suggested`) and how it came about (`suggested.from`: `photo`, `words` or `stated`, which the model reports as `amountFrom`). A stated weight teaches nothing about the model's judgement and is left out. Items from before `from` was kept count as photos when logged live, and are left out otherwise.

**Estimates for what the database lacks.** A name still without a food after linking gets the model's own estimate of its nutrients per 100 g (`estimateMissing` in core/suggest-meal.ts, through the `NutrientEstimator` port), in one call for the meal, so an item is never left counting as nothing merely because the database lacks the food. The estimate becomes an ordinary `Food` with source `estimate` and an `estimate:` id, so totals, recipes, leftovers and editing needed no special case; it is asked in the app's own definitions (available carbohydrate, fibre apart, fibre at 2 kcal/g), so it counts like a database food. The app keeps it in `user.db` (`user_foods`) as soon as it is made, since the items being edited already point at it, and shows it with an "Estimated" badge; the database candidates stay offered. When the estimate fails, the name is left for the user as before. Tested on 200 database foods: energy within 25% for 86%, the macros for 63-77%, vitamins and minerals rougher (spec: Nutrition model).

**Remembering what the user chose.** When the user picks a food for an item, the choice is kept for the name (`food_choices` in `user.db`, one row per name's words in any order, latest wins), under both the name shown and the one the model gave, which is what the next photo will likely say again. An estimate is remembered by its name too, so the same name is the same food rather than a new estimate each time. Linking takes a remembered name with the same words at once, with no model call. A name merely close to a remembered one gets that food at the head of its short list, marked "chosen before for ...", and the model judges whether the two mean the same food: photo names vary between photos of the same food (44% repeat word for word without hints, 93% with them), so an exact lookup alone would miss many, and a fuzzy rule deciding alone would be the brittle matching the model replaced. The list of what the user usually has carries the user's corrected names to the photo model, which is what makes names converge. Products are left out: they remember their own names (aliases).

**How names are matched.** The database puts the main food first, then preparation; "m."/"w/" introduces accompaniments and "u."/"w/o" exclusions. Swedish compounds are split: cutting off a part leaves the food ("fläskfilé" is fläsk), cutting off a base leaves only a description ("rödlök" is lök, "smördeg" is not smör). Cooking words count little, except that dry is never linked for cooked. Some nouns are too varied to stand for each other (sås, olja): there the front of the compound must match too. The word lists, and the database's words for what others call something else (zucchini, squash; one dried spice stands for all), are data in `food-words.ts`. They are mostly Swedish; English gets the structure but a thin list. `match.ts` still compares names as equals, for products and for what the user types in search. `SqlFoodDatabase.search` fills half its places with `food-match` results, since the right food may share no word with the name.

**How the screens and storage are kept apart.** Screens know only `src/data/contract.ts`. The SQLite code sits behind it, and its queries go through a small `Db` interface. On the phone that interface is expo-sqlite; in tests it is Node's built-in SQLite, so the tests run the real migrations and search the real `foods.db`. Screen logic that doesn't need React Native (the editing reducer, totals, error mapping) lives in `src/features/` and is tested the same way.

**Products in the food search.** `FoodPicker` shows the bundled foods first (`findFoods`), then a Products section: the user's own products that contain every word of the query (`matchingProducts`, features/products.ts; plain containment, because this is search the user reads, not a judgement of meaning), then Open Food Facts through the same `ProductSource.search` that automatic linking uses, asked 500 ms after typing stops, with stale answers ignored, at most ten shown and ids already among the user's own left out. A failed online search shows a muted line instead of an error, and the foods and own products still work offline. A product is picked through `onPickProduct`, separate from `onPick` because it is not a database food: `MealEditor` registers it with `ProductTools.adopt` (so it is in `known` and saved with the meal), adds `productFood(product)` to the lookup, and either links the item (keeping its grams, unlike `ProductTools.choose`, which applies the package size) or uses the product's id as the ingredient's `foodId`. `productsToSave` therefore also collects products referenced by ingredients of the recipes the meal uses (passed in from `lookup.recipes`); on reload `FoodsWithProducts.getMany` resolves any `product:` id, items' and ingredients' alike (tested).

The picker also has two buttons for the exact package. Scan barcode switches the picker to `BarcodeScanner` (components/BarcodeScanner.tsx), the camera view with permission handling, the barcode types and the once-per-code guard, extracted from the scan screen, which now uses it too; a code goes through `findByBarcode` (own products, then Open Food Facts) and a found product is picked like any other, while an unknown code offers photographing and an offline one offers trying again. Photograph package calls `ProductTools.readPackage(nameHint)` (features/use-products.ts): the capture of up to four photos, the label-reading model call, the barcode lookup, `productFromLabel` and the usage log, which the item's own "photo of label" (`readLabel`) is now built on, so the two cannot drift apart. The name hint is the search text, which starts as the item's or ingredient's name, and is the name given when the label has none.

**Units.** An item's amount is edited as grams or as a count (MealEditor's stepper). What one step is lives on `MealItem.unit` (`{ kind: 'piece' | 'portion', grams }`, columns `unit_kind` and `unit_grams` in `meal_items`; absent on older items, which read as one portion of the logged amount). The model reports `RecognizedItem.pieces`, how many separate pieces the amount is (0 for a dish, rice, soup); `unitFor` in core/suggest.ts turns that and the final grams into a unit, in this order: the model's piece count, a package's count, the unit of an earlier item the words repeat when that was a piece, else one portion of the final grams. That piece weight is the model's guess (its grams over its count). `resolveSuggestion` applies it last, after every amount adjustment, and there a known weight of one piece wins over the guess when the model counted pieces: first the weight of the earlier item the words repeat (if that was a piece), else the linked product's `Product.pieceGrams`. The item then weighs pieces times that weight (to a tenth of a gram), except where the words stated the amount, which stays and only the unit changes. `Product.pieceGrams` (column `products.piece_grams`, migration adding it to `products`) is the weight of one piece as printed on the package (the label prompt asks for `pieceGrams`, read by `parseLabel` and carried by `productFromLabel`, null meaning absent) or as the user set it: the editor action `setPiece` keeps the count (served grams over `baseGrams`), sets `baseGrams` to the new weight and marks the item `pieceSet`, and `productsToSave` writes it onto the item's product when the meal is saved. Editing the grams (`setGrams`) instead keeps `baseGrams` and changes the count. The app's `EditItem.baseGrams` is `unit.grams` (grams of one step, on the served side) and `unitKind` its kind; `buildMeal` writes them back as `unit`, and `setBase` (the whole-package button) makes one piece of that amount, while a dish's ingredient total makes one portion. The count is always derived (shown grams divided by `baseGrams`), never stored, so the two fields cannot disagree; setting a count dispatches `multiply`, which rounds to a tenth of a gram. The stepping rules (whole portions up, whole portions down above 1, halving below, minimum a quarter) and the parser for decimals and fractions (`parseAmount`) are pure functions in features/number.ts, tested in Node.

**Food search runs in memory.** All ~18,700 food names (two languages, both sources) are loaded when the app opens. SQLite's case-insensitive search only handles A–Z, so "ÄPPLE" would have missed "Äpple". Searching them in JavaScript takes a few milliseconds.

## Design principles, and why

**Core is pure.** `packages/core` contains logic and types only: no screens, no network, no file access. Anything that talks to the outside world is behind an interface in `ports.ts`, and the app or a tool supplies the implementation. This is the classic "ports and adapters" layout. It pays off three ways here: the spec requires swappable models and food databases; the nutrient and calibration math is where bugs would silently distort the numbers, so it must be easy to test; and the code stays platform-independent as the spec asks.

**A few interfaces are the swap points.**
- `VisionModel`: photo in, recognized items out. One implementation per provider (OpenRouter first, via BYOK). The model id is configuration.
- `FoodDatabase`: search names in a language, fetch foods by id. Implemented over SQLite in the app.
- `ProductSource`: package reading or barcode in, products out. Open Food Facts first. `LabelReader`: label photo in, printed values out, backed by a model call.
- `RecipeDecomposer`: dish name in, ingredient list out. Backed by a model call.

The adapters live in `packages/providers`, apart from core because they talk to the network, and apart from the app because the benchmark uses them too. The prompts sit beside the adapters and are shared by all of them, so swapping models never changes the question asked, and the benchmark measures exactly what the app sends. Calls use JSON-schema output so the reply can be parsed reliably, and temperature 0, because the same photo should give the same answer.

**The model and its correction travel together.** A model profile (`providers/src/models.ts`) pairs a model id with the gram correction the benchmark measured for it: Gemini 3.1 Flash Lite, ×1.12, with Gemini 3.5 Flash Lite, ×1.19, as fallback. Core's `suggestedItems` applies the factor when a model's answer becomes editable items, and keeps the raw estimate in each item's `suggested` field. Switching models therefore can't leave the wrong factor in place, and the factor can be recomputed later from logged data.

Every model call reports token usage, which feeds the usage ledger that cost guardrails and later billing rely on. It also reports what the call took and returned: milliseconds from request to answer, OpenRouter's id for the call (its "generation id", which finds the call on OpenRouter's activity page) and the model's answer as it came. These are for looking into a slow or wrong answer after the fact, so the ledger keeps the answers of only the newest 200 calls, and a development build prints each call to the dev server's log as it is recorded. A call that fails records nothing.

**Unknown is not zero.** A nutrient vector (`NutrientVector`) only has keys for amounts the source actually knows. Summing a meal where one food lacks a vitamin value produces a total flagged as *incomplete*, so later micronutrient views can tell a missing value from a zero. Calorie totals are shown as plain numbers: they mean what has been logged.

**Nutrient ids are a standard.** They are EuroFIR component codes (`PROT`, `FAT`, `VITC`...), the coding Livsmedelsverket publishes and USDA data maps to. Each nutrient has one canonical unit, and importers convert into it. Names for display live in the translation files, not in core.

**How Livsmedelsverket's data is mapped.** The import splits EuroFIR's `ENERC` into kcal and kJ by unit, renames `THIACLHCL` to `THIA`, and stores `WASTE` (inedible share) as a food attribute rather than a nutrient. Codes with no place in the catalog (`WHOLE_x`, `VITD_x`) are skipped and counted. A zero whose value type is "unknown" is dropped as unknown rather than kept as a measured zero, since it may be a placeholder for a gap; that affects 26 values across the whole database. Each food's category is Livsmedelsverket's main food group (e.g. "Grönsaker" / "Vegetables"), which serves as context for translating and matching names.

**How USDA FoodData Central's data is mapped.** USDA fills the gaps of Livsmedelsverket's database (spec: Food database). `tools/food-import` reads the Foundation Foods and SR Legacy downloads when given `--usda <dir>` (`src/usda.ts`, with tests). Nutrients are taken by USDA nutrient number and mapped to the same EuroFIR ids, converted to canonical units. Two conventions make a USDA food count like a Livsmedelsverket one. Carbohydrate is available carbohydrate: USDA's "by difference" figure includes fibre, so fibre is subtracted, and where fibre is unknown the carbohydrate stays unknown (except for animal foods, fats and dairy, and foods under 1 g). Energy is recomputed from the macronutrients with the EU factors (protein and carbohydrate 4 kcal/g, fat 9, fibre 2, alcohol 7), falling back to USDA's own figure only when a macronutrient is unknown, and a food with no energy at all is left out, since linking it would count as nothing. SR Legacy's fast-food, restaurant and baby-food categories and branded products are left out, and where Foundation and SR Legacy share a description the Foundation food wins. USDA has English names only, so each food's Swedish name and category were machine-translated once through OpenRouter ($0.42 for about 6,700 names) and are cached in the committed `tools/food-import/data/usda-sv.json`, so a rebuild never pays twice; their origin is `machine`, so they stay correctable. The data version is the build date plus a fingerprint of the content, so any change replaces the phone's copy and an unchanged rebuild does not.

**USDA as a gap filler, not a rival.** USDA has near-twins of many Swedish foods (milk, bread, minced beef). So `SqlFoodDatabase.search` ranks each source on its own, Livsmedelsverket for the full limit exactly as before and USDA for a third more places after it, and the linking short list is Livsmedelsverket's 13 as always plus USDA's best 4 (`BY_GAP`). Livsmedelsverket's candidates therefore never change because USDA exists, and the model still sees quail, tamarind or black pepper when the Swedish database lacks them.

**Each food once: USDA twins.** About 1,100 USDA foods are a Livsmedelsverket food over again ("Carrots, raw" and "Morot", most US beef cuts trimmed to lean against the Swedish cut). The import marks each as a twin (`foods.twin_of`, the Livsmedelsverket food's id), and `SqlFoodDatabase` leaves twins out of search, so a Swedish user gets the Swedish values. Whether two foods are the same is a judgement of meaning, so a model makes it, once, and the answers are cached in the committed `data/usda-twins.json` (`src/find-twins.ts`); a rebuild only applies them (`src/twins.ts`). Code only fetches candidates: for each USDA food, the 8 Livsmedelsverket foods closest in meaning, by embeddings (vectors that place texts of similar meaning near each other) of the English name and category, which both sources publish. The model, gemini-3.8-flash at low reasoning, sees each USDA food with its candidates and their main values and names the one it is, or none; it is told to keep a USDA food that is more specific (cheddar against a generic hard cheese, pig liver against pork). Pairs whose energy is more than 30% apart then go back to it at full reasoning, which undid most of them (a fatty cut against a lean one). The whole pass cost about $4.10 (6,686 foods). A word-overlap rule was tried first and found only 174 twins, while also pairing foods that differ. A twin is marked, not deleted, because a meal stores only the id of its food: a meal that linked the USDA food before keeps its values, and a remembered choice of it still works. Livsmedelsverket lists nearly every nutrient for every food (57 on average against USDA's 32), so nothing is taken over from the twin.

**A twin's names as aliases.** Hiding a twin also hides its name from the word matcher, which builds the linking short list from shared words: "tomato paste" shares none with Livsmedelsverket's "Tomato purée conc. canned", and was found before only through USDA's "Tomato, paste, canned". So `SqlFoodDatabase` indexes a twin's names as names of its Swedish food, and returns them on that food as `Food.aliases`; core's re-ranking (`findFoods`) and its same-words shortcut read aliases like the name. The model's sameness judgement doubles as a table of synonyms, with no rule of its own. A food reached through several names is listed once.

**Food ids carry their source.** Bundled foods are `lmv:123`; user-created foods get generated ids. Because an id never depends on a database row number, the food database can be rebuilt from a fresh import without breaking any recipe or logged meal that points at it.

## How the plan is made

```
 profile, weigh-ins, goal, meals, ticked days        (user.db, read once when Today opens)
        │
        ▼
 features/plan.ts ──▶ kcal per day, complete or not
        │
        ▼
 makePlan (core/plan.ts)
   profile.ts      formula estimate of maintenance, floor, allowed goals
   calibration.ts  maintenance from weight and intake, starting at the formula, noise fitted by maximum likelihood
   budget.ts       this week's budget and today's adapted target, from each past day's own saved target
   week-review.ts  a finished week's numbers against the recommendations (not part of makePlan)
        │
        ▼
 Today and Weight screens; the week's goal rate and today's plain target are saved
```

All of it is pure functions in core, so it is tested without a phone. Nothing derived is stored except the week's goal and each day's plain target: calibration is recomputed from the records each time, so correcting an old meal or weigh-in corrects everything after it, except what the past days were judged by.

**Targets per day** (`day_targets`, one row per day, written by `loadHome` each time Today opens, so the day's last value stays). A day's plain target is the calibrated maintenance with that day's weigh-in less the goal's deficit. `weeklyBudget` judges each past day by its saved target and plans today and the later days at today's, so what the past days left over or ate above their own targets is shared by today and the days after it, and a new weigh-in cannot rewrite the past. This replaces freezing the week's target when the week was first opened: on a week start that happened before the morning weigh-in, so the week ran on the previous day's estimate (2026-12-11: saved 34 seconds before the weigh-in, 110 kcal under the estimate that followed, which put Monday's target 190 kcal low). Re-working the whole week at today's estimate was the alternative; it makes a single weigh-in move the last day by up to seven times as much as the first (Rasmus's data: the estimate moved 35 kcal a day on average). The week's row in `week_targets` keeps only what must not change inside a week, the goal rate; its kcal figures are those of the first open and serve as the stand-in target for days in weeks before per-day targets, in the week in review.

**Days** (`core/days.ts`) are dates, decided once when a meal is logged and stored on it. Everything later is date arithmetic without time zones, so travel or a changed switch time never moves old meals.

**Calibration** (`core/calibration.ts`) fits a plain energy-balance model to the person's weigh-ins and logged intake. Weight follows intake minus maintenance, divided by the energy of a kilogram (ρ); logged intake is the true intake plus an error proportional to each meal; a weigh-in is the weight plus scatter. All errors are normally distributed and independent from day to day, so the whole model is linear and Gaussian, and a Kalman filter (a running estimate that trusts each observation according to how certain it is) computes it exactly, one day at a time. The filter tracks three unknowns: trend weight, maintenance at the first weigh-in's weight, and how much more is eaten on days that are not complete. The third is there because giving those days a typical intake plus noise would let the noise average out, and the filter would grow confident from days it knows nothing about; it starts with no prior of its own, so only the data decides it. Maintenance moves with weight by the formula's own slope (`maintenancePerKg`, worked out in `plan.ts` as the formula's change over one kilogram), so a long diet does not leave the estimate behind the shrinking body; the model stays linear.

The filter also gives the likelihood of the weigh-ins: how probable they are under the model, with the true intakes integrated out rather than taken as exact. The weigh-in scatter, morning and at other times, is set where that likelihood is highest (maximum likelihood), by a golden-section search on a log scale over a few dozen runs of the filter, about 4 ms for a simulated six weeks. How far a day that is not complete may stray from a typical one is the spread of the person's own complete days: a day's intake moves the weight by too little against the scale's scatter for the likelihood to see it, which a first version found when its search for that spread ran to the bottom of its range. The formula's estimate is the prior for maintenance, so the result blends from the formula toward the data exactly as fast as the data earns it. What is fitted is returned as `fit` (the scatter, the incomplete-day spread, the log-likelihood), so models can be compared on the same data.

The filter trusts every weigh-in it is given. A typo is caught at entry instead: the weight screen asks whether a weigh-in for today is right when it lies outside what the data expects (`questionableWeighIn`: the trend and its uncertainty plus the fitted scatter) at a false-alarm rate of one in a thousand, a product choice. A wrong weigh-in that is saved anyway inflates the fitted scatter, so it is deleted rather than lived with. This replaced an in-filter rule (above three spreads a weigh-in's variance was raised to the fourth power) whose numbers had no stated reason. Also removed, on Rasmus's decision of 2026-12-14 (see [the plan](plans/calibration-by-maximum-likelihood.md)): the water allowance after a large change in intake and the weekly-line scatter estimate (`weigh-in-noise.ts`) with its shrinking and bounds. Maintenance still drifts, for every reason other than weight, as a random walk whose speed is reasoned in the table below (Rasmus kept it, the same day).

**Where the calibration numbers come from.** What is not fitted to the person is fixed, each with its origin (`CalibrationSettings`, defaults in `DEFAULT_CALIBRATION_SETTINGS`, passed to `calibrate` so tests and the sweep can vary them). The sensitivity sweep (`pnpm --filter @scc/core calibration:sweep`, output in `scratch/calibration-sweep.md`) puts each at half and double over five simulated kinds of person and reports the error of maintenance and how often the filter's two-standard-error range covered the truth (it should be about 95%).

| Number | Value | Where it comes from | Effect on the result |
|---|---|---|---|
| `mealErrorShare` | 0.40 | The model benchmark: the chosen model's kcal error on 80 Nutrition5k plates, gram factor applied, its mean removed. The measures of that spread agree on 0.40 (the log of estimate over truth 0.39, the error as a share of the truth 0.39, the mean absolute error of 31.7% read as a normal spread 0.40); as a share of the estimate it is 0.45, raised by two plates misjudged two- to threefold. Cafeteria plates photographed under fixed light and no corrections by the user; typed and barcode meals get the same share, which overstates their error | Matters: at half, coverage falls to 90% as assumed and 89% under drift, and further where the model is already strained (diet start); at double, the filter is cautious (coverage 79–100%) |
| `formulaShare` | 10% | The round accuracy such formulas are commonly quoted at (spec.md) | Matters in the first weeks: at half, coverage 80% when the formula is 12% off |
| `photoBiasShare` | 4.5% | The benchmark's 90% range for the long-run bias after the gram factor (−8.1% to +6.7%), read as a normal spread | Small |
| `kcalPerKg` (ρ) | 7700 | The common rule of thumb for fat tissue, 3,500 kcal per pound | None at stable weight; while weight changes, maintenance is off by the daily deficit times ρ's error. Early weight loss is partly water and glycogen, worth much less per kg |
| Formula slope | about 10–20 kcal/kg | Mifflin-St Jeor's 10 kcal per kg times the activity factor, read off the formula the app uses | Keeps a long diet unbiased (simulated: under 50 kcal over 17 weeks) |
| `driftKcalPerDay` | 15 kcal/day per day | Reasoned, not measured: activity (5,000 more steps a day ≈ 170 kcal by the app's step formula; three 45-minute sessions a week ≈ 110), seasons (100–200, mostly steps) and the body saving energy in a long deficit (commonly put at 100–200 beyond what weight explains) each move maintenance 100–200 kcal over one to three months; ageing is negligible, a cycle or a short illness is noise. 150 kcal as one standard deviation over 90 days gives 150/√90 ≈ 15: about 80 over a month, 140 over a quarter, 290 over a year | A trade (simulated, at 0 / 8 / 15 / 25): the standard error after six steady months is 54 / 80 / 111 / 149 kcal; with maintenance really drifting 15 a day for 16 weeks, coverage is 70 / 82 / 93 / 97%; a 170 kcal new habit is 18 / 23 / 32 / 46% seen after four weeks and 31 / 41 / 55 / 69% after eight |
| Weigh-in scatter search range | 0.03–10 kg | The rounding of a weight entered to 0.1 kg (0.1/√12) below; far above any scale above, only to end the search | None: never reached on simulated people (tested) |
| Incomplete-day offset start | 10,000 kcal | Far wider than any day, so only the data decides; at ten times as wide, maintenance moved under 10 kcal against a standard error above 200 | None |
| Typo question | 1 in 1,000 | Product choice: how rarely an honest weigh-in may be questioned | Not part of the estimate |

**What the simplifications cost.** The model takes every kilogram as worth the same, water included. The sweep shows the cost: a simulated diet start with 1.5 kg of water lost over six days puts maintenance 403 kcal high with 14% coverage (the water rule it replaced kept that at 159 kcal and 95%, but its water was the same guess as the simulated world's), Whether a real person needs a water component is what the likelihood can tell, once there is enough history; a proposal is in [plans/calibration-water-component.md](plans/calibration-water-component.md). On Rasmus's own export of 2026-12-10 (a short export, too short to say much) the fitted morning scatter was about 0.4 kg, maintenance close to the old filter's, and none of the weigh-ins would have been questioned at entry.

The simulated people (`packages/core/test/sim/simulate.ts`) follow the filter's own model unless a test changes them: three equal meals a day, each logged with the benchmark's error. The tests under "fits the noise to the person" change the world instead: weigh-in scatter from 0.3 to 1.2 kg and other-time weigh-ins (found to within 15%), larger meal errors, a steady under-estimate of what was eaten, drifting maintenance over six weeks; those keep at least 90% coverage.

**The week in review** (`core/week-review.ts`, spec: Week in review) follows the same split. `weekSummary` works out a finished week's numbers from the same records the plan reads: average kcal, days logged and complete, the trend change, and nutrients over complete days as shares of energy or amounts a day, each against the Nordic recommendations held in one `reference` function, by sex and age band. Which nutrient ids make each measure is a table (`SOURCES`); omega-3 is a sum of four fatty acids, known for a food only when all four are. Vitamins and minerals carry two levels, the recommended intake and the average requirement, so the status can tell "a little low" from "too little"; measures left out for lack of values are returned too (`unknown`), so the screen and the model say so rather than stay silent. Each measure also carries the three foods that supplied most of it (`sources`), counted in code, so a fix for too much salt names the week's actual sausage rather than a guess. The model's per-nutrient fixes (`WeekAdvice.fixes`) name the measures they address; the parser keeps only ids the summary shows. The fingerprint starts with a version number, raised when the advice gains a part, so advice written by an older prompt shows as out of date instead of silently lacking it. A nutrient is computed per item, not per meal, so one food without a fibre value does not hide fibre for its whole meal, and it is dropped when too much of the energy has no value. The model (`WeekReviewer`, implemented by `OpenRouterModel.reviewWeek`) gets those numbers plus the food list and returns two short lists of advice; judging the food list is its job, the arithmetic is not. The advice is the one derived thing stored besides the week's target (`week_reviews` in user.db), because it costs a model call. It is stored with a fingerprint of what the model saw, rounded so a gram here or there does not count, so an edit to that week shows the advice as out of date instead of silently keeping or silently paying to replace it.

**Model calls only read, never calculate.** Activity text becomes structured fields that a fixed formula uses. Words become foods with grams like a photo does; a weight the words state is taken as given, and only a weight judged from a photo gets the photo gram correction. Leftovers come back as grams of each named item still on the plate, which core corrects and compares with what was served, so the first photo need not be kept.

## Data: two databases

| Database | Contains | Written by | Lifecycle |
|---|---|---|---|
| `foods.db` | ~2,600 Livsmedelsverket foods and ~6,700 USDA foods (about 1,100 of them marked as twins of Swedish foods and left out of search): nutrients per 100 g, Swedish and English names, category, scientific name (7.5 MB) | `tools/food-import`, at build time | Shipped inside the app, read-only on the phone, replaced wholesale on a data update |
| `user.db` | Meals, recipes, weight entries, products, estimated foods, the food chosen for each name, name corrections, the usage ledger, settings | The app | Lives on the phone; never replaced |

Splitting them means a food-data update can never touch the user's history, and the user's data stays small and easy to back up, export or sync later. The schemas are plain SQL in `packages/core/src/storage/schema.ts`, so the app (through `expo-sqlite`), the import tool and the tests (through Node's built-in SQLite) all run exactly the same definitions.

**How `foods.db` gets onto the phone.** On launch, the app compares the data version of its installed copy with the bundled one and, when they differ, has expo-sqlite copy the bundled file into place in its own native code. The bundled version comes from `foods-version.json`, which the import tool writes next to `foods.db` and the app compiles into its code, because a database inside the app bundle cannot reliably be opened where it lies; a test fails if the two versions disagree. The app never writes to the database folder itself, since Expo Go does not allow that. An installed copy that cannot be read, for example after a launch interrupted mid-copy, counts as missing and is copied again.

**Export.** `features/export.ts` turns the same `HomeData` the home and weight screens use (`loadHome`) into one row per day, so the exported calories, completion and trend are exactly what the calibration saw, with no second way of totalling a day. It is pure and tested in Node; `features/share-export.ts` writes the CSV to the cache folder (expo-file-system) and opens the share sheet with `expo-sharing`, which Expo Go includes. Sharing a file rather than text keeps the share menu offering Drive, email and the like, and keeps a year of rows out of a message body. The day's columns rather than every weigh-in and meal keep it readable in a spreadsheet; the full backup below copies `user.db` instead.

**Backup and restore.** A backup is `user.db` itself, taken with SQLite's serialize (`Db.serialize`, expo-sqlite's `serializeAsync`) as one consistent file image, so nothing has to be written or read field by field, and a backup holds every table the schema will ever add without code changes. `rollbackImage` (data/backup.ts) marks the image as a plain database rather than WAL (write-ahead logging, the journal mode user.db runs in), because a WAL-marked image cannot be opened in memory or on its own. Restoring (`AppData.restoreBackup`) opens the picked file as a separate in-memory database (`deserializeDatabaseAsync`, adapted by `adaptExpoMemoryDb`, whose transactions run on its single connection), and `prepareBackup` checks it: it must be SQLite, have `meals` and `settings`, and have a `user_version` no higher than this app's migrations, else `BackupError` says which. It then runs the same migrations as user.db, so a backup from an older app version is brought to the current schema on the copy, never on the live data. `replaceUserData` then empties every table in user.db and fills it from the backup inside one transaction, naming columns from user.db so their order does not matter, with foreign keys checked at commit; a failure rolls everything back. Replacing rows in the open database rather than swapping the file avoids closing user.db under running screens and expo-sqlite's restriction on writing into its own folder. Afterwards `useReopen` (data/index.tsx) closes and reopens the databases as at launch, which unmounts every screen, so nothing shows data read before the restore. The platform side (`features/share-backup.ts`) writes the image to the cache folder and shares it with `expo-sharing`, and picks a file with `expo-document-picker`. All of this except the picker and the share sheet is platform-free and tested in Node (data/backup.test.ts), where `serialize` is done with `VACUUM INTO` a temporary file.

Conventions that make later sync possible without a migration (spec: local-first): every user record has a stable string id, `created_at` and `updated_at`, and deletions set `deleted_at` instead of removing the row. Schema changes are append-only migrations, with the version in SQLite's `user_version`.

Food names are one row per food and language, with `origin` saying whether the name came from the source, a machine translation or the user. That is what makes "translated once, stored, corrected over time" (spec: Localization) concrete. A user's correction to a bundled name lives in `user.db` (`food_name_overrides`) so it survives food-data updates.

## Localization

All interface text lives in `apps/mobile/src/i18n/`. English is the source language, and its strings live in `source.ts`, each next to a required translator note: where it appears, what it means, length limit, what placeholders stand for. There is no `en.json`; English is read straight from the source, so it cannot drift. Translations are flat JSON files, one per language. A glossary fixes recurring terms like "portion" and "maintenance" (Swedish "underhållsbehov", the energy-balance sense). The app's test command runs a check that fails if a note is missing, a translation is missing or extra, placeholders don't match, or a glossary term lacks a translation. Keys are type-checked, so code cannot refer to a string that doesn't exist.

Translations are written by agents and then reviewed by a stronger model: `pnpm --filter @scc/mobile i18n:review --apply` (`apps/mobile/scripts/review-translations.ts`, its pure parts in `review-lib.ts`) sends the strings not yet reviewed, in batches of 40 with the English, the note and the glossary, to Claude Sonnet through OpenRouter, writes its minimal corrections (only when their placeholders match), and records each passed string in the committed `src/i18n/reviewed.json` as a hash of English, note and translation together. The i18n check (`checkReviewed` in checks.ts) fails on any translation whose hash is missing or different, and the test suite runs that check, so a new or edited string cannot be committed until it is reviewed; changing the English or the note asks for a new review too. The hash is a small pure function rather than `node:crypto`, so checks.ts stays free of platform code. A full review costs about $0.04 per 40 strings; a usual change reviews a handful.

Numbers inside strings are formatted by code with the active locale, never typed into translations: the portion count is formatted by code, and Swedish gets its decimal comma from the formatter. The chosen language is not saved yet; that arrives with the settings table.

Adding a language: write `locales/<code>.json` (machine-translated with the notes and glossary) and add one line to `locales.ts`. The check then holds it to the same rules.

**Carbohydrate is shown by region.** Stored values are always available carbohydrate with fibre apart (spec: Nutrition model); `features/carbs.ts` decides only what Today shows: the same, or total carbohydrate with fibre added, as North American labels count it. The default comes from the phone's region (expo-localization), so a Swede using the app in English still sees the Nordic way, and the choice in settings (`carbs`) overrides it. Calories never depend on it.

Food names don't go through these files: they come from the food database in the user's language. The model is told the user's language, so its suggestions match those names directly.

## Choosing the model: the benchmark

`tools/model-bench` runs the app's own adapter and prompt against Nutrition5k, a public set of cafeteria plates with every ingredient weighed. It works in three steps:

- `bench:prepare` draws a seeded sample of 80 test dishes, balanced across calorie levels and ingredient counts, and extracts one frame from each of four side cameras for 20 of them.
- `bench:run` calls each model, caching every answer so an interrupted run resumes without paying twice.
- `bench:score` writes `bench/results.md`, a compact summary.
- `bench:report` writes `bench/report/report.md`, the full technical report: method with the exact prompt, charts drawn as SVG by the tool's own code (no chart library), a photo gallery of easy and hard dishes, and CSVs of every call and every dish for your own analysis. It works from cached results, so regenerating it costs nothing.
- Both `results.md` and the report open with a terms section and an overall-score table. The definitions live once in `src/terms.ts`, so every document explains a term the same way and the explanations come back on every regeneration. The overall score (`src/composite.ts`) turns each kind of metric into 0-100 and takes a weighted average; weights and scales sit in one list there, which is the one place to change if what matters to the app changes.

Models are ranked on calorie error per meal, the number a user sees on each plate. Each model also gets a **correction factor**: total true weight over total predicted weight across all dishes. It is a ratio of sums because the calorie target is set from intake totals, not from a typical dish. The report then shows how wrong the total would be over periods from one meal to a year, before and after correction, since the error of totals is what drives the target. Errors of totals are estimated by nested bootstrap (`periodError` in `src/metrics.ts`): each draw resamples the dishes, then draws the meals from that resample, with the factor fixed. Judging the factor only on the dishes it was fitted on would hide the risk that it fits other dishes less well. Intervals elsewhere (MAPE, factor, long-run bias) are ordinary bootstraps over the dishes, and two models are compared by paired bootstrap. It also shows whether the bias changes with portion size (a slope on a log scale; 1 means one factor fits all sizes), how precisely 80 dishes pin the factor down, consistency across the five views of the same plate, ingredient recall, failure rate, latency and cost per 1,000 photos.

Calories in the benchmark come from Nutrition5k's own ingredient table, matched to each model's item names, so differences between models aren't blurred by our Swedish database's coverage of American dishes. Spending is capped by `--budget`: before each call the expected cost is reserved, so parallel calls can't overshoot the cap together. Images and model answers stay in a git-ignored `.cache/`. The sample, the models and the report are committed.

## External services

| Service | Used for | When | Credentials |
|---|---|---|---|
| Expo EAS | Builds the APK, keeps its signing key, serves over-the-air updates | Build time; the installed app checks for updates | The owner's Expo account, signed in on the Mac |
| Livsmedelsverket open API | Source of `foods.db` | Build time only, never from the phone | None |
| USDA FoodData Central | Second source of `foods.db` (bulk JSON downloads, public domain) | Build time only, downloaded by hand into the benchmark's cache | None |
| Open Food Facts | Looking up packaged products by name or barcode; sends only those and a generic client name | At runtime, when a package is not among the user's products | None |
| Nutrition5k (Google Cloud Storage) | Benchmark photos and weighed truth | Benchmark preparation only | None |
| OpenRouter | Recognizing photos, decomposing dishes; the benchmark | At runtime, per photo; benchmark runs | The user's own key (BYOK), in secure device storage on the phone; `OPENROUTER_API_KEY` in the git-ignored root `.env` for the benchmark |
| Supabase | Hosted proxy and anonymous auth | Later, after BYOK works | Not built yet |

## Tooling

- **pnpm workspace** (`pnpm-workspace.yaml`): the three folders are packages that depend on each other by name (`@scc/core`, `@scc/mobile`, `@scc/food-import`). `node-linker=hoisted` in `.npmrc` gives a flat `node_modules`, which Expo's bundler handles most reliably.
- **TypeScript everywhere, strict.** Core is consumed as source (no build step), and Expo's bundler, vitest and tsx all compile TypeScript directly. Core is an ES module (`"type": "module"`), which Node-based tools need to load it.
- **Expo SDK 58.** Add app libraries with `npx expo install`, which picks versions compatible with the SDK. `apps/mobile/AGENTS.md` (from Expo's template) reminds agents to check current Expo docs rather than memory.
- **vitest** for tests, **tsx** to run TypeScript tools from the command line.

Commands, from the repo root:

```bash
pnpm install
```

```bash
pnpm test
```

That runs every package's tests, including the translation check.

```bash
pnpm typecheck
```

```bash
pnpm --filter @scc/food-import build-db
```

```bash
pnpm --filter @scc/mobile start
```

## Building and updating the app

- **Expo Go** is for trying changes: it loads the code from the dev server on the Mac and keeps its own data, so changes can be iterated on quickly. It cannot run without the Mac, so it is not how the app is used day to day.
- **The standalone app** is an APK (Android's installable app file) built by Expo's cloud service, EAS, from `apps/mobile/eas.json`. The `preview` profile makes an APK for direct installation. Everything git does not ignore in the whole repository is uploaded for a build, because the app uses the workspace packages; `.env` and the benchmark's `.cache/` are ignored.
- **Beta testers** install the `preview` APK from the link EAS gives for the build. Their data stays on their phones (backups as above). Each uses their own OpenRouter key, made under the owner's account with a credit limit, so spend is seen per person and a key can be revoked alone.
- **Over-the-air updates** (`expo-updates`) replace the app's JavaScript and assets without a new install. They cannot replace native code, so each build carries a runtime version, a fingerprint of everything native. An update only reaches builds with the same fingerprint: the worst case is an update that does not arrive, never one that crashes for lack of native code. The last line of Settings shows which update the phone runs (`features/app-version.ts`, from `expo-updates`), so an update can be confirmed there against the dashboard's update id. Before publishing, compare the build's fingerprint (`npx eas-cli build:view <id> --json`, field `runtime`) with the code's (`npx expo-updates fingerprint:generate --platform android`, in `apps/mobile`); if they differ, a new build is needed instead. Publishing to the `preview` channel reaches the beta testers too. From `apps/mobile`:

```bash
npx eas-cli update --channel preview --environment preview --platform android --message "<what changed>"
```

## Not built yet

- User-added foods and name corrections: `user_foods` holds estimates now, but the user cannot add a food of their own yet, and nothing uses `food_name_overrides`.
- Hosted mode: the Supabase proxy and anonymous accounts.
- Machine translation of food names for further languages (USDA's Swedish names are done).
- The machine-translation script for interface strings: so far the Swedish strings were written by an agent working from the notes and glossary.
- Synonyms for names the model and Livsmedelsverket use differently (e.g. knäckebröd, which the database calls "hårt bröd").
