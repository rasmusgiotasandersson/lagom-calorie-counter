# #93 The chosen day stands out clearly in the week's bar

Scope: project

## What this is about

Reported, on [#92](92-the-week-bar-highlights-the-day.md): very unclear. In the light theme the faded fill washes out, the part over the target most of all.

## What will change

Nothing is faded. The chosen day's stretch is drawn taller than the bar, in its own colours, with a frame in ink. The light theme's yellow is made stronger so it stands off the empty track.

## How it is checked

Tests, typecheck, and the component rendered in both themes.

## Outcome

Built as planned and rendered in the light theme through a stand-in for React Native. Tests and typecheck pass. Not seen on a phone.
