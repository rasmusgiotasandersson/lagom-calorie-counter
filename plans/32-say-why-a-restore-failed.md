# Say why a restore failed

Scope: project

Rasmus, 2026-12-21: restoring a backup in Expo Go failed with only "could not restore". The same file restores on the computer with the same code, so the cause is on the phone and the message hides it.

## What will change

The restore failure message also shows the technical reason, and which of the two steps failed: reading the file or restoring it.

## How it is checked

Tests and typecheck; Rasmus tries again in Expo Go.

## Outcome

Done on 2026-12-21: an unexpected failure shows an alert with the step and the reason. The cause of the failure itself is still open.
