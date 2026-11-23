# Architecture

This document maps the code: where each part lives, how the parts fit together, and why they are shaped this way. [spec.md](spec.md) says what the app does; this says how it is built. It is updated in the same commit as any change to the structure, so it always describes the code as it is.

## The repo at a glance

```
simple-calorie-counter/
├── apps/
│   └── mobile/              The phone app (Expo, React Native, TypeScript)
│       ├── App.tsx          Root screen; Expo Router replaces it when real screens arrive
│       ├── src/i18n/        Interface text in every language
│       │   ├── source.ts    English strings, each with its required translator note
│       │   ├── locales/     One JSON file per translation (sv.json)
│       │   ├── locales.ts   The registry of supported languages
│       │   ├── glossary.json Fixed translations of recurring terms
│       │   ├── checks.ts    The rules (notes present, keys and placeholders match)
│       │   └── index.ts     Setup, language switching, locale-aware number and date formatting
│       └── assets/data/     foods.db, the bundled food database (built by tools/food-import)
├── packages/
│   └── core/                Platform-independent logic, no React Native, no network, no disk
│       ├── src/nutrients.ts Nutrient catalog and vector math
│       ├── src/model.ts     Domain records: foods, recipes, meals, weight entries
│       ├── src/ports.ts     The swappable interfaces: vision model, food database, recipe decomposer
│       ├── src/resolve.ts   Turning logged items into nutrients
│       ├── src/suggest.ts   Turning a model's answer into editable items, with the gram correction
│       ├── src/storage/     SQLite schemas and migrations
│       └── test/            Unit tests (vitest)
│   └── providers/           Adapters that implement core's interfaces against outside services
│       ├── src/prompts.ts   The recognition and decomposition prompts and their JSON schemas
│       ├── src/openrouter.ts OpenRouter: VisionModel + RecipeDecomposer over one HTTP call each
│       └── src/models.ts    Model profiles: which model to use and its gram correction factor
├── tools/
│   └── food-import/         Build-time CLI: Livsmedelsverket's API → foods.db
│       ├── src/api.ts       Polite fetching: cache in .cache/, 4 requests at a time, retries
│       ├── src/map.ts       Pure mapping from API JSON to food rows (the part with tests)
│       ├── src/db.ts        Writes foods.db atomically using core's schema
│       └── src/main.ts      The command
│   └── model-bench/         Benchmarks vision models through OpenRouter on Nutrition5k
│       ├── bench/models.json   The candidate models
│       ├── bench/manifest.json The sampled dishes and their weighed truth (seeded, reproducible)
│       ├── bench/results.md    The scored report, once a run has happened
│       └── src/             Pure logic (sampling, name matching, metrics, budget) apart from downloads and the CLI
├── spec.md, PROJECT.md      What and why (product)
├── architecture.md          How (this file)
└── .template/, scratch/     Repo process tooling and working notes, not app code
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

The adapters live in `packages/providers`, apart from core because they talk to the network, and apart from the app because the benchmark uses them too. The prompts sit beside the adapters and are shared by all of them, so swapping models never changes the question asked, and the benchmark measures exactly what the app sends. Calls use JSON-schema output so the reply can be parsed reliably, and temperature 0, because the same photo should give the same answer.

**The model and its correction travel together.** A model profile (`providers/src/models.ts`) pairs a model id with the gram correction the benchmark measured for it: Gemini 3.1 Flash Lite, ×1.12, with Gemini 3.5 Flash Lite, ×1.19, as fallback. Core's `suggestedItems` applies the factor when a model's answer becomes editable items, and keeps the raw estimate in each item's `suggested` field. Switching models therefore can't leave the wrong factor in place, and the factor can be recomputed later from logged data.

Every model call reports token usage, which feeds the usage ledger that cost guardrails and later billing rely on.

**Unknown is not zero.** A nutrient vector (`NutrientVector`) only has keys for amounts the source actually knows. Summing a meal where one food lacks a vitamin value produces a total flagged as *incomplete*, so the interface can show it as "at least". Treating gaps as zeros would quietly understate intake, which matters for the micronutrient views the spec wants later.

**Nutrient ids are a standard.** They are EuroFIR component codes (`PROT`, `FAT`, `VITC`...), the coding Livsmedelsverket publishes and USDA data maps to. Each nutrient has one canonical unit, and importers convert into it. Names for display live in the translation files, not in core.

**How Livsmedelsverket's data is mapped.** The import splits EuroFIR's `ENERC` into kcal and kJ by unit, renames `THIACLHCL` to `THIA`, and stores `WASTE` (inedible share) as a food attribute rather than a nutrient. Codes with no place in the catalog (`WHOLE_x`, `VITD_x`) are skipped and counted. A zero whose value type is "unknown" is dropped as unknown rather than kept as a measured zero, since it may be a placeholder for a gap; that affects 26 values across the whole database. Each food's category is Livsmedelsverket's main food group (e.g. "Grönsaker" / "Vegetables"), which serves as context for translating and matching names.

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

All interface text lives in `apps/mobile/src/i18n/`. English is the source language, and its strings live in `source.ts`, each next to a required translator note: where it appears, what it means, length limit, what placeholders stand for. There is no `en.json`; English is read straight from the source, so it cannot drift. Translations are flat JSON files, one per language. A glossary fixes recurring terms like "portion" and "maintenance" (Swedish "underhållsbehov", the energy-balance sense). The app's test command runs a check that fails if a note is missing, a translation is missing or extra, placeholders don't match, or a glossary term lacks a translation. Keys are type-checked, so code cannot refer to a string that doesn't exist.

Numbers inside strings are formatted by code with the active locale, never typed into translations: the portion buttons are one string, `×{{factor}}`, and Swedish gets its decimal comma from the formatter. The chosen language is not saved yet; that arrives with the settings table.

Adding a language: write `locales/<code>.json` (machine-translated with the notes and glossary) and add one line to `locales.ts`. The check then holds it to the same rules.

Food names don't go through these files: they come from the food database in the user's language. The model is told the user's language, so its suggestions match those names directly.

## Choosing the model: the benchmark

`tools/model-bench` runs the app's own adapter and prompt against Nutrition5k, a public set of cafeteria plates with every ingredient weighed. It works in three steps:

- `bench:prepare` draws a seeded sample of 80 test dishes, balanced across calorie levels and ingredient counts, and extracts one frame from each of four side cameras for 20 of them.
- `bench:run` calls each model, caching every answer so an interrupted run resumes without paying twice.
- `bench:score` writes `bench/results.md`.

Models are ranked on calorie error per meal, the number a user sees on each plate. Each model also gets a **correction factor**: total true weight over total predicted weight across all dishes. It is a ratio of sums because the calorie target is set from intake totals, not from a typical dish. The report then shows how wrong a week's total of 21 meals would be, before and after correction, since that error is what drives the target. It also shows whether the bias changes with portion size (a slope on a log scale; 1 means one factor fits all sizes), how precisely 80 dishes pin the factor down, consistency across the five views of the same plate, ingredient recall, failure rate, latency and cost per 1,000 photos.

Calories in the benchmark come from Nutrition5k's own ingredient table, matched to each model's item names, so differences between models aren't blurred by our Swedish database's coverage of American dishes. Spending is capped by `--budget`: before each call the expected cost is reserved, so parallel calls can't overshoot the cap together. Images and model answers stay in a git-ignored `.cache/`. The sample, the models and the report are committed.

## External services

| Service | Used for | When | Credentials |
|---|---|---|---|
| Livsmedelsverket open API | Source of `foods.db` | Build time only, never from the phone | None |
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

## Not built yet

- Screens: capture, edit items, log, history, weight entry, settings. Navigation will use Expo Router, with routes in `apps/mobile/src/app/`.
- The app's SQLite layer: opening both databases, running migrations, the `FoodDatabase` implementation.
- Calibration math in core.
- The USDA fallback import and machine translation of missing food names.
- The machine-translation script for interface strings: so far the Swedish strings were written by an agent working from the notes and glossary.
