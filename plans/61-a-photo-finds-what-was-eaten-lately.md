# #61 A photo finds what was eaten lately, and a search is cleared in one tap

Scope: project

## What this is

Reported 2026-12-28: julmustfralla and vörtbröd with Christmas ham and mustard, together and each alone, never got the breads, though both were among recent meals. Reproduced with a made-up history: typed words find them; a photo cannot, since since [#55](55-a-photo-shows-what-kind-of-food-it-is.md) it is read without the list, the matching afterwards sees only "soft dark bread", and what was eaten once is not offered for a photo at all.

## What will change

The matching call sees the photo again, and is offered the recent meals' items too, with when they were eaten. The kind of bread still comes from the first, unswayed reading, so code keeps refusing another kind.

## How it is checked

Tests; the screenshot crop with a habit of the crispbread must still give soft bread. No photo of the two Christmas breads is at hand (spend cap $0.05).

Also: behind "Byt" the search text had to be erased letter by letter. It is selected when the search opens, and a button empties it.
