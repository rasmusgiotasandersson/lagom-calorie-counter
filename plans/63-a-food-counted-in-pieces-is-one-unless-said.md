# #63 A food counted in pieces is one unless said otherwise

Scope: project

## What this is

Reported 2026-12-28: writing "pepparkaka" and getting six is very strange; food counted in pieces should always default to 1. The model was told to give a usual item its usual weight, the usual count included, when the words give no amount.

## What will change

With no number said, a food counted in pieces is one piece, also when the person usually has more. A number said, pieces seen in a photo, and words pointing back to a meal ("samma som igår") still give their amount.

## How it is checked

The real chain with a made-up habit of six pepparkakor (spend cap $0.05).
