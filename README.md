# Lagom Calorie Counter

**Calories, close enough.**

Lagom aims to be the simplest possible way to log what you eat, so that you actually keep doing it. Take a photo of your plate, type a few words, scan a barcode or paste a recipe link: use whichever is quickest in the moment. Lagom works out what is on it and how much, and the meal is logged in seconds; change anything it got wrong with a tap. No weighing, no searching long lists of foods, no account.

It is free and open source, and it uses AI to read your meals. The AI is not free to run, so you pay only what it actually costs, to the AI service directly and with no markup from us. For its maker, logging about ten meals a day for a month on a small, cheap model, that came to roughly 50 cents a month, or about a fifth of a cent per meal. There is no subscription and no ads.

And it does the part other apps skip: it watches your weight, learns how your own body responds, and keeps a weekly calorie budget honest. Your estimates can be a fifth off and it still works, because they are off the same way every day.

*Lagom* (the short name, for friends) is Swedish for "just the right amount".

The app's web page, with a step-by-step guide to getting a key: https://rasmusgiotasandersson.github.io/lagom-calorie-counter/

## What it is like to use

- **A photo, a few words, or both.** "Two gingerbread biscuits and a glass of milk" works as well as a picture of lasagne. The suggestion comes back in a couple of seconds, and everything in it can be changed: rename it, step the amount up or down (by pieces, portions or grams), or pick another food.
- **Packaged food is looked up, not guessed.** Scan the barcode or photograph the label. A product you have eaten before is found at once, and a scanned one counts as a portion, not the whole box.
- **Cooked from a recipe?** Paste the link. Lagom reads the recipe and counts the dish from its ingredients, scaled to the servings you ate.
- **Left some on the plate?** Photograph what remains, and only what you ate is counted.
- **A week, not a day.** You steer by a weekly budget. A big Friday does not break anything: the days after it ease off a little, and Lagom tells you so calmly. It has no streaks and no scores.
- **Your own scale has the last word.** Weigh in when you like. Lagom fits a trend line, works out how many calories your body actually needs from what you log and how your weight moves, and sets your target from that, for keeping your weight, losing it or gaining it at a pace you choose. It has a calorie floor and a cap on how fast it will help you lose, and it is not a medical app.
- **The whole nutrient picture when you want it.** Open any meal for vitamins, minerals and fats, and see the week's totals against the Nordic Nutrition Recommendations. Foods come from Livsmedelsverket's food database (Swedish) and the US USDA's, in Swedish or English.

## Why rough is fine

Every calorie counter is wrong by some amount. What breaks them is inconsistency: a number you cannot trust on Monday and cannot compare on Friday. Lagom does not chase exact grams. It keeps one consistent estimator and checks it against the one number you can measure, your weight, so the error cancels out. The longer you use it, the better its picture of you gets.

## Yours, on your phone

Your meals and weigh-ins are stored on the phone, with no account and no server of ours. A meal's photos are deleted after 48 hours. The vision models can be swapped, and you can use your own key from the model provider's service, so nobody's usage bill grows behind your back; a meal costs about a fifth of a cent with a small model, in the maker's own use.

## Get it running

**On an Android phone, in a few minutes:**

1. Make an account at OpenRouter, the service that runs the AI, and add a few dollars of credit (a meal costs about a fifth of a cent, so it lasts). [The web page](https://rasmusgiotasandersson.github.io/lagom-calorie-counter/) shows how, step by step.
2. Open the [latest release](https://github.com/rasmusgiotasandersson/lagom-calorie-counter/releases/latest) on your phone, download the `.apk` file and open it. Android asks you to allow the install; allow it just for that.
3. Open Lagom, go to **Settings** and paste your key. Take a photo of your next meal.

**Stuck, or would rather not do it alone?** [Open an issue](https://github.com/rasmusgiotasandersson/lagom-calorie-counter/issues/new) or write to me on [LinkedIn](https://www.linkedin.com/in/rasmusanderssongbg/) and I will help you get started.

**iPhone, or building it yourself:** there is no iPhone download yet. The step-by-step guide, [INSTALL.md](INSTALL.md), builds and runs Lagom from its source code, on Android or on an iPhone without paying Apple; it takes about twenty minutes, and an AI agent such as Claude Code or Codex can follow it for you.

## Where it stands

A hobby project, built by Rasmus Andersson with an AI agent, and its maker is its first user. It is built for Android first with React Native and Expo; there is no app-store release yet, so today you run it from this repository (below). Not everything is finished, and it is honest about being an estimate: how the vision models compare is measured in [the benchmark report](tools/model-bench/bench/report/report.md).

## Run it

You need Node and [pnpm](https://pnpm.io), and a phone with Expo Go or an Android or iOS simulator.

```bash
pnpm install
pnpm --filter @scc/mobile start
```

`pnpm test` runs the tests and `pnpm typecheck` checks the types, in every package.

## For people working on it

It is worked on with [Hemvist](https://github.com/rasmusgiotasandersson/hemvist-app): what it is for and what has been decided are in [PROJECT.md](PROJECT.md), the full specification in [spec.md](spec.md), how the code is organised in [architecture.md](architecture.md), the work ahead in [PLAN.md](PLAN.md), and the identity in [brand/brand.md](brand/brand.md).

- `apps/mobile/`: the app.
- `packages/core/`: the logic that does not depend on the phone (nutrients, the calorie budget, the weight trend and its calibration).
- `packages/providers/`: the outside services the app calls: vision models through OpenRouter, and Open Food Facts for packaged products.
- `tools/`: the food database import and the benchmark that compares vision models on recognising meals.

## Built with Hemvist

Lagom Calorie Counter is built by one person and an AI agent working together in [Hemvist](https://github.com/rasmusgiotasandersson/hemvist-app), a free, open-source desktop app that keeps a long-running project as plain files (markdown in git), so that you and any AI agent can pick up exactly where the last session left off. What this app is for, every decision made and the plan ahead are in this repository for anyone to read. If you would like to work on something of your own this way, Hemvist is free to download.

## Licence

MIT, see [LICENSE](LICENSE). The MIT licence covers the code in this repository. The data it carries comes from other sources and keeps their licences:

- **Food database** (`apps/mobile/assets/data/foods.db`): foods from the [Swedish Food Agency's food database](https://www.livsmedelsverket.se/en/about-us/open-data/food-composition-data/) (Livsmedelsverket), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and foods from the US Department of Agriculture's [FoodData Central](https://fdc.nal.usda.gov/) (the Foundation and SR Legacy sets), which is public domain (CC0). The Swedish names of the USDA foods were machine-translated, and some foods were left out or merged, so the database is an adaptation of the originals, not a copy. The app credits the Swedish Food Agency in its settings.
- **Benchmark photos** (`tools/model-bench/bench/report/photos/`): a few downscaled photos, and values derived from them, from the [Nutrition5k](https://github.com/google-research-datasets/Nutrition5k) dataset by Google Research (Thames et al., CVPR 2021), licensed CC BY 4.0. The photos were reduced in size.
- **Open Food Facts** is not bundled: packaged products are looked up online one at a time, and only the ones you scan are stored on your phone.
