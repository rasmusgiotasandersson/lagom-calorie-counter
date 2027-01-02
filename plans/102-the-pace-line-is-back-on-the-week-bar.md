# #102 The pace line is back on the week's bar

Scope: project

## What this is about

Rasmus, 2027-01-02: put back the line on the week's bar for where today should end. It was taken away the day before in [#95](95-no-pace-line-on-the-week-bar.md).

## What will change

The line and the text that explains it return as they were before #95: a thin line without a name, where the week's intake should stand at the end of today, left out when that is the week's target itself. The target and need lines keep their rule from [#90](90-lines-only-when-several-things-are-marked.md).

## How it is checked

Tests, typecheck and the component rendered to a picture.

## Outcome

Built by taking back #95's code and wording, so the line behaves as it did; nothing else had changed in those places since. The Swedish sentences were already reviewed, so the translation review cost nothing. Tests and typecheck pass, and the component was rendered in both themes through a stand-in for React Native. In the dark theme the line is hard to see where it crosses the chosen day's very light stretch, as it was before #95. Not seen on a phone.
