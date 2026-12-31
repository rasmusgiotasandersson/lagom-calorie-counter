# #82 The usual never overrides what was written, and shows itself

Scope: project

Words are read against what the person usually has, which mostly fills in the right thing. It goes wrong when the words say more than the usual item does (a chain's product, a more exact kind). [#81](81-words-naming-a-brand-are-not-a-repeat.md) covers only foods read with a brand.

What changes:

1. When the words for a food are not the usual item's name, the model is asked whether they mean that item or say something more. If more, the words hold.
2. A row taken from the usual says so, and one tap reads it from the words instead.

Checked with tests on made-up figures, and with the real model through the app's own code.

## Outcome

Done 2026-12-31. The model is asked about every repeat in words that are more than the item's name, not only where the reading's own name differs: that name was the plain one for a named chain product, so the first build let it through, which only the run through the app's code showed. On twenty made-up and everyday pairs asked twice, 38 of 40 were right; the two misses were one invented slang word, which is then looked up as ordinary food. "Not my usual" resolves the words through the renaming path, which does not search for a brand's values.
