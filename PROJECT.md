# PROJECT.md

## What this repo is

A calorie counter for people who have quit calorie counters (proposed name Lagom Calorie Counter, see [brand/brand.md](brand/brand.md); the working name is simple-calorie-counter). Photograph your plate or write what you had, correct the guess if it is off, and the meal is logged. Absolute accuracy is not the goal: the app learns from your weight trend what your estimates are worth and sets the calorie target from that, so a consistent estimator is enough. It is a phone app built by the owner (product manager and architect) together with an agent, who is its first user; a hobby with a business path kept open but not built toward.

The idea: snap a photo of what you are about to eat, correct the model's suggestion if needed, and the app estimates the nutrients. Absolute calorie accuracy is not the goal. The app calibrates the calorie target against the owner's weight trend, so a consistent estimator is enough, and it supports goals from maintaining to losing or gaining at a chosen rate.

Settled direction: React Native with Expo and TypeScript, Android first, platform-independent core logic, local-first storage, photos kept only briefly on the phone, swappable models with bring-your-own-key always available, and hard guardrails against unexpected hosted token spend. Full detail, including the user flow, calibration approach, cost guardrails and open questions, is in [spec.md](spec.md).

How the code is organized, and why, is in [architecture.md](architecture.md).

The agreed working mode is plan first and align before building: the owner approves the spec, then asks the agent to implement.
