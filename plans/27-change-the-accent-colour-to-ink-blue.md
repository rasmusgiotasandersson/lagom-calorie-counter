# #27 Change the accent colour from beetroot to ink blue

Scope: project

Rasmus found the beetroot accent reads as pink, which skews the app's look towards one audience; the brief says "for everyone". He chose ink blue (#27496D) from four alternatives on 2026-12-21. The accent is replaced in the tokens, the brand text and boards, the landing page and the app's palette and icons. Checked by the contrast figures of the pairs the brand lists and by seeing the app in Expo Go.

## Outcome

Done 2026-12-21. Beetroot `#8A2F4A` became ink blue `#27496D` (dark set: `#8FB1D6`, text `#AEC6E3`, label `#0E1A28`) in the tokens, brand text, boards, landing page, the app palette and the icon files. Contrast figures in `brand.md` were recomputed for the changed pairs; `contrast.json` has only its two light-set values updated, its dark-set ones are stale. Typecheck and tests pass; the look was not seen on a phone by the agent.
