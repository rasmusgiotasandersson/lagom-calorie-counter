# Simple calorie counter

A phone app for calorie and nutrition tracking with as little effort as possible: take a photo of what you are about to eat, correct the model's suggestion if needed, and the app estimates the nutrients. Absolute accuracy is not the goal. The app calibrates your calorie target against your weight trend, so a consistent estimate is enough, for goals from keeping your weight to losing or gaining it at a chosen rate.

It is built with React Native, Expo and TypeScript, Android first. Your data is stored on the phone, photos are kept there only briefly, and the vision models can be swapped, with the option of using your own API key (a personal key for the model provider's service), so nobody's token spend runs up unexpectedly.

A hobby project, built by Rasmus Andersson with an AI agent, and its first user. It is worked on with [Hemvist](https://github.com/rasmusgiotasandersson/hemvist-app): what it is for and what has been decided are in [PROJECT.md](PROJECT.md), the full specification in [spec.md](spec.md), how the code is organised in [architecture.md](architecture.md), and the work ahead in [PLAN.md](PLAN.md).

## Run it

You need Node and [pnpm](https://pnpm.io), and a phone with Expo Go or an Android or iOS simulator.

```bash
pnpm install
pnpm --filter @scc/mobile start
```

`pnpm test` runs the tests and `pnpm typecheck` checks the types, in every package.

## What is where

- `apps/mobile/`: the app.
- `packages/core/`: the logic that does not depend on the phone (nutrients, the calorie budget, the weight trend and its calibration).
- `packages/providers/`: the outside services the app calls: vision models through OpenRouter, and Open Food Facts for packaged products.
- `tools/`: the food database import and the benchmark that compares vision models on recognising meals.

## Licence

MIT, see [LICENSE](LICENSE).
