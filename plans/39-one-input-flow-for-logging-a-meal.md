# #39 One input flow for logging a meal

Scope: project

## What this is about

Asked for by Rasmus on 2026-12-22: logging has grown complicated and uneven. A control is often missing (add a photo, write a recipe, the weight of one piece) because of how, and in what order, the meal was entered. There should be one flow with optional parts, combined in any order, without ever losing control or starting over, and no workflow may get worse. Photos taken in the app should also be selectable when choosing a photo. The expectation is simpler logic and less code.

## What goes missing today, and why

- **After Estimate** no photo can be added or removed, and the recipe link cannot be added or changed. Composing (`review.tsx`, phase `compose`) and editing are two different screens in one file.
- **A saved meal after 48 hours** has no words field and no photos: the panel is drawn only while the kept source exists. The meal's words are stored but not shown.
- **A scanned known product** has no words field or photos either, as it never gets a source.
- **Scanning** starts a new meal; it cannot add to the one being composed (only through an item's food search).
- **Screenshots of a recipe** have a second photo row that appears only after a link failed.
- **Label and ingredient list** can only be photographed with the camera, not chosen from the library.
- **The weight of one piece** shows only when the model counted the item in pieces; an item cannot be switched between pieces and portions.
- `review.tsx` and `meal/[id].tsx` repeat the day stepper, saving, the unused-text prompt and the lookup handling.

## Proposal

One meal screen, for a new meal and a saved one, with three parts that are always there:

1. **What it is estimated from** (all optional): one row of photos with add by camera or library, a barcode, and one text field. A link pasted in the field is read as a recipe, so the link field and the second photo row go away; the model says which pictures are a plate, a label or a recipe.
2. **The items**, editable, with add by hand. Every item has the same controls whatever it came from: grams, count, pieces or portion with the weight of one, food, label photo (camera or library).
3. **Save.**

Rules that keep control and predictability:

- A model call happens only on a tap: **Estimate** when something was added that has not been used yet, **Update** when it was changed.
- What was set by hand stays through an update, as now.
- A barcode of a known product adds its item at once, with no model call, also to a meal already under way.
- When the original photos are gone (48 hours), a new photo or new words add items and leave the existing ones as they are.
- The buttons on Today stay (take a photo, choose, scan, write) and open this screen with that action already done, so nothing takes more taps.

## Needs deciding

- **Photos taken in the app, in the picker.** (a) Save them to the phone's gallery: they show in any picker, but stay until deleted by hand, may be copied to a cloud photo service, and need a new build. It departs from "photos kept only briefly on the phone" (PROJECT.md). (b) A row of the app's own photos from the last 48 hours beside "choose photo": keeps the principle and needs no build, but they are not in the phone's picker. Proposed: (b).

## How it will be checked

The existing tests, new tests for the draft's state (what is unused, what an update keeps, adding to a meal without its photos), and each path above tried on screen: photo, choose, scan, write, link, saved meal before and after 48 hours.

## Outcome

Built as proposed on 2026-12-22, with (b) for the photos (Rasmus). Not yet tried on a screen: there is no iOS simulator on the computer and the emulator's Expo Go is too old, so this waits for Rasmus on the phone.

- One component, `MealScreen`, serves a new meal and a saved one; `useMealInputs` replaced the separate first estimate and re-estimate. The scan screen, the old recognition panel and the second photo row are gone.
- Added on Rasmus's report during the work: grams typed for a single food now become the step of − and + (before, they stepped by the model's 11 g, or 100 g for an item added by hand).
- The recipe reader now gets every photo, and says which show the recipe. With a plate photo first it read no recipe (0 of 4, also with a prompt line saying to look at all of them) until each picture was numbered in the request (4 of 4 in both orders, a lone plate 0 of 4). About $0.027.
- The code did not get shorter: the two old screens and their parts came out, and what made the controls always available, plus the recent photos, went in (about +800 −770 lines outside tests and strings).

### After trying it (2026-12-22)

Rasmus found the screen confusing, "a whole cockpit of controls", with no need for it to be more complicated than before. The first version had read "never lose a control" as "show them all". Now a new meal is a text field, Photo, Scan and Estimate; photos are chosen in a sheet; once there are items the inputs fold to one line; the hint texts are gone and the day is one line. The food rows are unchanged. Not seen on a screen by the agent.

## One button on Today (2026-12-23)

Rasmus: with one meal screen, Today needs one button, "Log", not take a photo, choose, scan and write. "Choose photo" there opened the phone's gallery, which does not hold the photos taken in the app; the meal screen offers them. Without a key, Scan barcode stays as before.
