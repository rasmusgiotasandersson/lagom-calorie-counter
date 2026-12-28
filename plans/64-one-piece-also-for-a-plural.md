# #64 One piece also for a plural without a number

Scope: project

## What this is

Rasmus, 2026-12-28, on [#63](63-a-food-counted-in-pieces-is-one-unless-said.md): it should be 1 as long as no specific number is given. The plural "pepparkakor" still gave the usual six.

## What will change

The instruction says the plural alone, and words like "några", give no number.

## How it is checked

The same sentences through the real chain (spend cap $0.05).

## Outcome

Done on 2026-12-28. The instruction alone was not enough: "pepparkakor till kaffet" or "pepparkakor" still copied the usual six in some runs. The usual number is now left out of what the model is told about a habit, which fixed all cases, "det vanliga till kaffet" and "samma som igår" still giving six from the recent meal. "det vanliga" with no such meal in the last days has no number to take. Spend about $0.08.
