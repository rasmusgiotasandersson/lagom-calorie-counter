# Read the picked backup

Scope: project

Rasmus, 2026-12-21: restoring in Expo Go failed with "Missing 'READ' permission". The document picker copies the file to a cache folder that Expo Go does not let the file system module read.

## What will change

The backup is picked with expo-file-system's own picker, which gives a file the app may read. It is the user's original, so it is no longer deleted after reading. No native change.

## How it is checked

Typecheck and tests; Rasmus restores in Expo Go.

## Outcome

Done on 2026-12-21 as planned. expo-document-picker stays installed, unused: removing it is a native change. Not yet tried on the phone.
