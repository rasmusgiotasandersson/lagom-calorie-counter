# Architecture

This document maps the code: where each part lives, how the parts fit together, and why they are shaped this way. [spec.md](spec.md) says what the app does; this says how it is built. It is updated in the same commit as any change to the structure, so it always describes the code as it is.

## The repo at a glance

```
simple-calorie-counter/
├── apps/
│   └── mobile/              The phone app (Expo, React Native, TypeScript)
│       ├── App.tsx          Root screen; Expo Router replaces it when real screens arrive
│       ├── src/i18n/        Translations, glossary, translator notes and their checker
│       └── assets/data/     foods.db, the bundled food database (built by tools/food-import)
├── packages/
│   └── core/                Platform-independent logic, no React Native, no network, no disk
│       ├── src/nutrients.ts Nutrient catalog and vector math
│       ├── src/model.ts     Domain records: foods, recipes, meals, weight entries
│       ├── src/ports.ts     The swappable interfaces: vision model, food database, recipe decomposer
│       ├── src/resolve.ts   Turning logged items into nutrients
│       ├── src/storage/     SQLite schemas and migrations
│       └── test/            Unit tests (vitest)
├── tools/
│   └── food-import/         Build-time CLI: Livsmedelsverket's API → foods.db
├── spec.md, PROJECT.md      What and why (product)
├── architecture.md          How (this file)
└── .template/, scratch/     Repo process tooling and working notes, not app code
```

The three top-level code folders separate code by **where it runs**:

| Folder | Runs | Depends on |
|---|---|---|
| `packages/core` | Anywhere: the phone, Node, tests | Nothing outside itself |
| `apps/mobile` | On the phone | `core`, Expo and React Native |
| `tools/*` | On a developer machine, at build time | `core`, Node |

Dependencies point only toward `core`, never out of it. That is what keeps core logic testable in milliseconds on a laptop and reusable if an iOS app, a web app or a server ever needs the same math.

## How a meal flows through the code

```
 camera ──photo──▶ VisionModel.recognize ──items (name, grams, kind)──▶ app shows editable list
                   (ports.ts; adapter in app)                                   │
                                                                                ▼
                                    primitive item ──▶ FoodDatabase.search ──▶ food id
                                    composite dish ──▶ RecipeDecomposer ──▶ ingredients ──▶ FoodDatabase.search
                                                                                │
                                                                                ▼
                         resolveMeal (resolve.ts) ──▶ nutrient totals ──▶ saved to user.db
```

Only the first step and the decomposition call a model. Everything after resolution is local and instant, so editing a portion or swapping an ingredient recomputes without a network call or token cost. The photo exists only in memory for the duration of the call.

## Design principles, and why

**Core is pure.** `packages/core` contains logic and types only: no screens, no network, no file access. Anything that talks to the outside world is behind an interface in `ports.ts`, and the app or a tool supplies the implementation. This is the classic "ports and adapters" layout. It pays off three ways here: the spec requires swappable models and food databases; the nutrient and calibration math is where bugs would silently distort the numbers, so it must be easy to test; and the code stays platform-independent as the spec asks.

**Three interfaces are the swap points.**
- `VisionModel`: photo in, recognized items out. One implementation per provider (OpenRouter first, via BYOK). The model id is configuration.
- `FoodDatabase`: search names in a language, fetch foods by id. Implemented over SQLite in the app.
- `RecipeDecomposer`: dish name in, ingredient list out. Backed by a model call.

Every model call reports token usage, which feeds the usage ledger that cost guardrails and later billing rely on.

**Unknown is not zero.** A nutrient vector (`NutrientVector`) only has keys for amounts the source actually knows. Summing a meal where one food lacks a vitamin value produces a total flagged as *incomplete*, so the interface can show it as "at least". Treating gaps as zeros would quietly understate intake, which matters for the micronutrient views the spec wants later.

**Nutrient ids are a standard.** They are EuroFIR component codes (`PROT`, `FAT`, `VITC`...), the coding Livsmedelsverket publishes and USDA data maps to. Each nutrient has one canonical unit, and importers convert into it. Names for display live in the translation files, not in core.

**Food ids carry their source.** Bundled foods are `lmv:123`; user-created foods get generated ids. Because an id never depends on a database row number, the food database can be rebuilt from a fresh import without breaking any recipe or logged meal that points at it.

## Data: two databases

| Database | Contains | Written by | Lifecycle |
|---|---|---|---|
| `foods.db` | ~2,600 Livsmedelsverket foods: nutrients per 100 g, Swedish and English names, category, scientific name | `tools/food-import`, at build time | Shipped inside the app, read-only on the phone, replaced wholesale on a data update |
| `user.db` | Meals, recipes, weight entries, the user's own foods and name corrections, the usage ledger, settings | The app | Lives on the phone; never replaced |

Splitting them means a food-data update can never touch the user's history, and the user's data stays small and easy to back up, export or sync later. The schemas are plain SQL in `packages/core/src/storage/schema.ts`, so the app (through `expo-sqlite`), the import tool and the tests (through Node's built-in SQLite) all run exactly the same definitions.

Conventions that make later sync possible without a migration (spec: local-first): every user record has a stable string id, `created_at` and `updated_at`, and deletions set `deleted_at` instead of removing the row. Schema changes are append-only migrations, with the version in SQLite's `user_version`.

Food names are one row per food and language, with `origin` saying whether the name came from the source, a machine translation or the user. That is what makes "translated once, stored, corrected over time" (spec: Localization) concrete. A user's correction to a bundled name lives in `user.db` (`food_name_overrides`) so it survives food-data updates.

## Localization

All interface text lives in `apps/mobile/src/i18n/`. English is the source language. Each English string sits next to a required translator note (where it appears, what it means, length limit, placeholders). A glossary fixes recurring terms like "portion" and "maintenance". A check script fails if a note is missing, a translation is missing or extra, or placeholders don't match. Adding a language is one JSON file plus one line in the locale registry.

Food names don't go through these files: they come from the food database in the user's language. The model is told the user's language, so its suggestions match those names directly.

## External services

| Service | Used for | When | Credentials |
|---|---|---|---|
| Livsmedelsverket open API | Source of `foods.db` | Build time only, never from the phone | None |
| Vision model provider (OpenRouter first) | Recognizing photos, decomposing dishes | At runtime, per photo | The user's own key (BYOK), in secure device storage. Not built yet |
| Supabase | Hosted proxy and anonymous auth | Later, after BYOK works | Not built yet |

## Tooling

- **pnpm workspace** (`pnpm-workspace.yaml`): the three folders are packages that depend on each other by name (`@scc/core`, `@scc/mobile`, `@scc/food-import`). `node-linker=hoisted` in `.npmrc` gives a flat `node_modules`, which Expo's bundler handles most reliably.
- **TypeScript everywhere, strict.** Core is consumed as source (no build step), and Expo's bundler and vitest both compile TypeScript directly.
- **Expo SDK 58.** Add app libraries with `npx expo install`, which picks versions compatible with the SDK. `apps/mobile/AGENTS.md` (from Expo's template) reminds agents to check current Expo docs rather than memory.
- **vitest** for tests, **tsx** to run TypeScript tools from the command line.

Commands, from the repo root:

```bash
pnpm install
```

```bash
pnpm test
```

```bash
pnpm typecheck
```

```bash
pnpm --filter @scc/food-import import
```

```bash
pnpm --filter @scc/mobile start
```

## Not built yet

- Screens: capture, edit items, log, history, weight entry, settings. Navigation will use Expo Router, with routes in `apps/mobile/src/app/`.
- The app's SQLite layer: opening both databases, running migrations, the `FoodDatabase` implementation.
- The OpenRouter `VisionModel` and `RecipeDecomposer` adapters, and the prompts.
- Calibration math in core.
- The USDA fallback import and machine translation of missing food names.
