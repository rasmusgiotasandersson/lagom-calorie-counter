# #81 A product named with its brand is not taken for a repeat

Scope: project

Reported: a chain's product typed in words, without a photo, still got a usual dish of the same kind. The model read the brand and the product's name and, in the same answer, marked it as a repeat of the usual dish; the repeat went before the package, so nothing was looked up. [#80](80-a-branded-product-is-never-replaced-by-a-habit.md) changed only the step that matches a photo.

What changes: a food with a brand is a repeat only when the earlier item is that product, by its name or by the person's own product it points at.

Checked through the app's own code with the reporter's backup, kept outside the project.

## Outcome

Done 2026-12-31. Run four times through the app's own data code and the real model with the reporter's history: the model still marked the repeat each time, and the product was searched for and logged with the maker's values (0.015 USD). The earlier tries had made-up histories, where the model never marked a repeat, which is why [#80](80-a-branded-product-is-never-replaced-by-a-habit.md) was reported as fixing it.
