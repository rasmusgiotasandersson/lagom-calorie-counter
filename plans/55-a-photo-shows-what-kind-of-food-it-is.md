# #55 A habit does not override the kind of food a photo shows

Scope: project

## What this is

Reported 2026-12-27: a photo of soft white bread with cheese was logged as Wasa Falu rågrut, a crispbread. The photo prompt says that a food matching something the person usually has is that item, without saying that it has to be the same kind of food.

## What will change

The rule for photos: what is seen decides the kind of food; a usual item of another kind is not it.

## How it is checked

The thumbnail in the reported screenshot (not the original photo) through the real chain with a made-up habit of Falu rågrut, before and after, and a photo case where the habit should still apply (spend cap $0.05).

## Findings, 2026-12-27

Test image: the thumbnail cut from the screenshot, 98 × 132 pixels, so weaker than the photo the app sends. Habit: made up. Model: the app's.

| What was tried | Read as Falu rågrut |
|---|---|
| Today's prompt | 6 of 6 |
| A rule that a usual item of another kind is not it | 6 of 6 |
| The same, and a description of what is seen asked for before the name | 6 of 6 |
| No list of usual items | 0 of 4 ("smörgås med ost") |

With the description asked for, the model wrote "square crispbread with a grid pattern" of a triangle of soft bread: the list shapes what it sees, so a rule in the same call does not help. No change to the app was made. Spend about $0.04.

## To decide (Rasmus)

- **Look first, match after (recommended).** The photo is read without the usual items, then a small text call matches what was seen to them, judging whether it is the same kind. Costs one more call per photo, and the habit can no longer help the model recognize what is in the picture, only what it described.
- **No usual items for photos.** Simplest, but a photo of the usual gingerbread is no longer logged as that one.

Rasmus, 2026-12-27: try "look first, match after". It applies to a photo without words; with words the list is still sent with the photo, since words can refer back to earlier meals.
