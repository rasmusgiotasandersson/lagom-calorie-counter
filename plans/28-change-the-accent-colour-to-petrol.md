# #28 Change the accent colour from ink blue to petrol

Scope: project

Rasmus preferred petrol (#1F5B5E) to ink blue after seeing the blue in the app, on 2026-12-21. The accent is replaced the same way as in [#27](27-change-the-accent-colour-to-ink-blue.md): tokens, brand text, boards, landing page, the app's palette, the toast and the icons. Checked by recomputed contrast ratios for the changed pairs and by seeing the app in Expo Go.

## Outcome

Done 2026-12-21. Ink blue became petrol `#1F5B5E` (dark set: `#7FC0C0`, text `#9AD0D0`, label `#0A1E1F`) in the tokens, brand text, boards, landing page, the app palette, the toast and the icons. Contrast ratios for the changed pairs were recomputed in `brand.md` and for the two light-set values in `contrast.json`; its dark-set values are stale. Typecheck and the 211 tests pass.
