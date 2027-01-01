# #98 The photos kept in the app can be taken out of it

Scope: project

## What this is about

Rasmus, 2027-01-01: getting a photo taken in the app out of it, to share it, is far too awkward. The camera's photos never reach the phone's gallery. He asked for all stored photos in one zip, the way the backup works, or at least a way to see them in full size and save them where he likes.

## What will change

Settings gets the photos the app still keeps (taken in the app, or used for a saved meal, the last 48 hours) as one zip file: shared through the share menu, or saved in a folder on the phone, as the backup is. Each photo is the largest version kept (1600 pixels on the long side), named by when it was taken or its meal saved, and is in the file once.

How long photos are kept does not change.

## How it is checked

Tests of what goes into the file, typecheck, and the zip opened by another program.

## Outcome

Built as above, as a card of its own in Settings with two buttons, share and save. `features/photo-zip.ts` makes the file, `features/share-photos.ts` reads the kept photos and hands it over. It needed one new library, `fflate`, in plain JavaScript, so no new build. The file made for sharing would have outlived the 48 hours the photos are kept, so it is deleted at the next start of the app.

Checked with tests, the typecheck, and a zip of two pictures opened by `unzip`. Not yet tried on a phone. The translation review cost $0.012.
