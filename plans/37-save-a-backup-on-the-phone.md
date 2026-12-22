# Save a backup on the phone

Scope: project

Rasmus, 2026-12-22: a backup can only leave through the share dialog. He wants to save it on the phone, to move it where he likes or hand it to the agent.

## What will change

A second button, "Save to this phone", lets the user pick a folder and writes the backup there. expo-file-system only, no native change. Android does not allow the Downloads folder itself to be picked.

## How it is checked

Tests and typecheck; then on his phone.

## Outcome

Done on 2026-12-22 as planned; translation review cost $0.006. Typechecked and tested, not yet tried on a phone.
