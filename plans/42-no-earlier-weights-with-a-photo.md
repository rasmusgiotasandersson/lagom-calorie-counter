# #42 With a photo, the model is given no earlier weights

Scope: project

[#41](41-a-known-piece-weight-never-overrides-the-estimate.md) did not hold on the phone (2026-12-23): from a photo the model answered 36 g, the listed piece weight, with a range of 30–45 g drawn around it, although told the listed weight is no evidence. So with a photo the list of what the person usually has names the items without any weight, and the model cannot copy one. Words alone still get the weights. A standardized product gets its known piece weight from the code, as #41 does.

## How it will be checked

Tests of the prompt's text. What the model estimates from a photo without the number shows on the phone.

## Outcome

Built as planned (2026-12-23): `earlierText` leaves the weights out of the usual items when the request has a photo, in recognition and in recall with pictures. Weights of recent meals (sent only with words) and of saved recipes are still listed. Not tried against the real model: no photo of the food is kept, so the phone shows it.
