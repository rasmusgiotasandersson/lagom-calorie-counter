# #95 No pace line on the week's bar

Scope: project

## What this is about

Rasmus, 2027-01-01, on the week's bar: lines were drawn before they were needed, which [#90](90-lines-only-when-several-things-are-marked.md) had already settled for the day. It ends the pace line, which Rasmus asked for on 2026-12-19.

## What will change

The week's bar marks the same two things as the day's, by the same rule, and nothing else. The pace stays as a sentence under the bar.

## How it is checked

Tests, typecheck and the component rendered.

## Outcome

Built as planned; the translation review cost under one US cent. Tests and typecheck pass, and the component was rendered through a stand-in for React Native. Not seen on a phone.
