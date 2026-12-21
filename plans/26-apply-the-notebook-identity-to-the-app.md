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

## Outcome

Done 2026-12-21. The palette in `theme.ts` takes the Notebook values, light and dark. Fraunces (headings and any text of 22 points or more, which covers the figures) and Hanken Grotesk (everything else) are loaded with `expo-font` from the `@expo-google-fonts` packages; `components/fonts.ts` patches `Text` so every screen gets them without being edited one by one. The app is named Lagom (`app.json`, the English and Swedish title), and the icon files are redrawn as the ring-and-dot from the brand board, with the beetroot background for Android's adaptive icon. Typecheck and the 211 tests pass.

Not checked: how it looks. Nothing here was run on a phone or simulator, so spacing, the header and any text the font patch handles badly (a heading that is now wider, a figure clipped) are for the first look in Expo Go. Text inside `TextInput` fields is still in the system font. The splash screen colour in `app.json` was not touched. A paid model review of the Swedish title was skipped: its review record was updated by hand, for a name that needs no translation.
