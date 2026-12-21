# #26 Apply the Notebook identity to the app, for a trial build

Scope: project

## What this is

Rasmus wants to try a build with the new look before the repository is published. The chosen direction is A, Notebook, in [brand/brand.md](../brand/brand.md): paper and ink with one beetroot colour, Fraunces for headings and figures, Hanken Grotesk for text, and the name Lagom.

## What will change

- The app's palette in `apps/mobile/src/components/theme.ts` takes the Notebook colours from `brand/tokens.ts`, light and dark.
- The two fonts are loaded and used: Hanken Grotesk for text, Fraunces for headings and figures.
- The app's name and icon become Lagom (`app.json`, the icon files).
- The title in `src/i18n/source.ts` and any screen showing the old name follow.

## How it will be checked

Typecheck and tests pass; the app is started and looked at on a screen (web or simulator) in light and dark.

## Open

Whether the icon (ring with a dot) is drawn exactly as on the brand board: the board is the reference.
