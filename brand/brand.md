# Brand: Lagom Calorie Counter (working name: simple-calorie-counter)

Drafted 2026-12-21 by an agent following [the design module](../modules/design/design.md), from the project's own documents and Rasmus's description of the app, for him to react to. It was not worked out in conversation: the brief and the feel below are the agent's reading, and nothing here is settled until Rasmus has said yes to it. Plan item [#25](../plans/25-design-run-and-readme-pitch.md).

## Brief

- **What it is.** A phone app that estimates what you ate from a photo or a few words, lets you correct it in seconds, and steers a weekly calorie budget against your own weight trend, so the estimates only have to be consistent, not exact.
- **Who it is for, in what moment.** Adults who want to keep, lose or gain weight at a chosen pace and have quit calorie counters before because logging took too long or felt like being graded. The moment: at the table, phone in hand, hungry and a little impatient, perhaps a little guilty. A second moment: Sunday evening, looking at the week.
- **What has to be true after ten seconds.** "This will not make me weigh my food or feel bad. It is light, and it gets it roughly right."
- **The category's common looks (from general knowledge of the apps, not checked against screenshots).** Green is the most common accent (Lifesum, Yazio, MyNetDiary), alongside blue (MyFitnessPal, Cronometer) and orange (Lose It!), usually with white rounded cards, progress rings, fruit-and-vegetable illustration, a cheerful voice and badges or streaks. Photo-based newcomers add a black, minimal "AI" look.
- **Neighbours (from the App Store listings searched in December 2026):** MyNetDiary, Lifesum, Yazio, Calory, SnapCalorie, Calorie Mama and a crowd of "Simple/Fast calorie" apps. The product must not be mistaken for any of them.
- **Constraints.** A phone app (React Native, Android first), light and dark, Swedish and English (so å, ä, ö and long Swedish words), no illustration budget, open-source fonts only. Hobby project; the first user is its maker.

## Values and feel

- **What we want to elicit:** relief, calm, being trusted, quiet competence, a little humour.
- **What we must never elicit:** guilt, being graded, clinical or medical, gamified, "AI demo", diet culture, cheap.
- **Is / is not:** warm, not cute. Plain, not clinical. Honest, not harsh. Light, not careless. Human, not gamified.
- **Scales.** Tone: lighthearted-leaning, never silly. Temperature: warm. Volume: quiet. Era: classic with contemporary care. Hand: organic over engineered. Reach: for everyone. Pace: calm. Role: a friend who knows what they are doing. It may move: an error is gentler than a settings page, and a weight-trend that moves the right way may be a touch warmer.
- **References from outside the category.** Not yet asked. Rasmus: three things you love and three you dislike, from anywhere (a cookbook, a shop, a label, a train station), and what it is about each. The kitchen-notebook direction below is the agent's guess at where they would land.

## Directions

Three boards, rendered and checked, kept so the reasoning stays visible:

- [A, Notebook](directions/notebook.html): cream paper, ink, one petrol colour, a marker highlight; Fraunces and Hanken Grotesk.
- [B, Instrument](directions/instrument.html): a kitchen scale; cool graphite, tabular mono figures, one signal-orange; IBM Plex Sans and Mono.
- [C, Glaze](directions/glaze.html): flat ceramic colour fields, a heavy grotesque, yolk yellow; Bricolage Grotesque and Hanken Grotesk.

**Recommendation: A, Notebook.** The job of the brand is relief, and A is the only direction whose colour, type and paper-like ground read as unhurried and human; B's precision is on-message about calibration but risks the finance-dashboard look a person trying not to obsess does not want, and C's volume fights a product whose whole promise is quiet. A also leaves the category's green-and-white default entirely, and the one strong element it owns is the serif figure: numbers set like words. What each direction makes Rasmus feel is the question that decides it, ahead of which he likes.

## The chosen system (A, pending Rasmus)

- **Type.** Fraunces for headings and every figure (tabular figures, never the sans), in the plain weight-axis version the fonts folder holds, Hanken Grotesk for text. Scale in [tokens.css](tokens.css): 13, 16, 20, 24, 32, 44, 56 px. Both SIL OFL, files and licences in [fonts/](fonts/).
- **Colour.** Paper `#F5EFE3`, page `#FBF7EE`, ink `#2B2723`, muted `#6A6153`, rule `#DDD3C0`, petrol `#1F5B5E` (actions and the one bar), marker `#F2D27A` (one highlight per screen, never text). Over budget is said in ink and words, and on the calorie bars the part over the target is marker yellow (on light ground the stronger `#E9B63D`), over the energy need as well orange `#D4702F` (dark `#E0834A`) (Rasmus, 2027-01-01), never red; red is reserved for errors. An evening (dark) set is in the tokens, since the app follows the phone's setting.
- **Shape and space.** Small radii (8 and 10 px), hairline rules instead of shadows, generous line height. No glass, no gradients.
- **Imagery.** The user's own food photos, nothing else. No stock illustration, no fruit icons.
- **Motion.** Short, easing out (120 and 240 ms), none under the reduced-motion setting.
- **Voice.** Plain and a little dry. We say *roughly 650*, not *Great choice!*. Friday running over is *the week has room for it*. Never: streak, crush, unlock, journey, guilt-free, cheat day, budget blown.
- **Logo.** The wordmark is *lagom* in Fraunces SemiBold with the o in petrol. The icon is a ring with a dot (a plate seen from above, and a target hit), in petrol with cream and marker; it holds at 16 px. All on [board.html](board.html).

### Contrast, computed with `modules/design/contrast.py`

**Light**

| Pair | Colours | Ratio | Level |
|---|---|---|---|
| text on background | `#2B2723` on `#F5EFE3` | 12.9:1 | AAA |
| text on surface | `#2B2723` on `#FBF7EE` | 13.9:1 | AAA |
| muted text on background | `#6A6153` on `#F5EFE3` | 5.3:1 | AA |
| muted text on surface | `#6A6153` on `#FBF7EE` | 5.7:1 | AA |
| label on brand | `#FFF8EC` on `#1F5B5E` | 7.3:1 | AAA |
| brand-coloured text on background | `#1F5B5E` on `#F5EFE3` | 6.8:1 | AAA |
| danger text on background | `#A3261B` on `#F5EFE3` | 6.4:1 | AA |
| success text on background | `#36633A` on `#F5EFE3` | 6.1:1 | AA |
| warning text on background | `#8A5A00` on `#F5EFE3` | 5.2:1 | AA |
| text on marker highlight | `#2B2723` on `#F2D27A` | 10.1:1 | AAA |
| label on success | `#FFF8EC` on `#36633A` | 6.6:1 | AA |
| label on danger | `#FFF8EC` on `#A3261B` | 7.0:1 | AA |

**Dark**

| Pair | Colours | Ratio | Level |
|---|---|---|---|
| text on background | `#F1E9DB` on `#1E1A17` | 14.3:1 | AAA |
| text on surface | `#F1E9DB` on `#28231F` | 12.9:1 | AAA |
| muted text on background | `#B3A690` on `#1E1A17` | 7.2:1 | AAA |
| muted text on surface | `#B3A690` on `#28231F` | 6.5:1 | AA |
| label on brand | `#0A1E1F` on `#7FC0C0` | 8.4:1 | AAA |
| brand-coloured text on background | `#9AD0D0` on `#1E1A17` | 10.1:1 | AAA |
| danger text on background | `#F08A7C` on `#1E1A17` | 7.1:1 | AAA |
| success text on background | `#8FC48F` on `#1E1A17` | 8.6:1 | AAA |
| warning text on background | `#E0B050` on `#1E1A17` | 8.6:1 | AAA |
| text on marker highlight | `#F1E9DB` on `#6A561A` | 5.9:1 | AA |

Muted text passes AA, not AAA, on paper; use it for secondary lines only. The marker is a background, never a text colour.

## Name

The working name is the folder's, *simple-calorie-counter*, which is a description, not a name (and a crowd of apps share it). Brief for a name: it should say what the app believes (consistency over precision) without saying "calorie" or "diet", survive in Swedish and English, be easy to say and spell after hearing it once, and not sound like a fitness brand.

| Candidate | Kind | In favour | Against |
|---|---|---|---|
| **Lagom Calorie Counter** | borrowed (Swedish) | Means "just the right amount", the product's whole idea, and a Swedish word for a Swedish maker; short; known abroad | Common word: a Java and Scala microservices framework (lagom/lagom on GitHub, 2.6k stars) and other products carry it; a loved cliché in Swedish design |
| Ballpark | idiom | Says "roughly right" in one word | An English-only idiom; many apps with the word; `ballpark.com` and `.app` are taken |
| Roughly | evocative | Honest about being an estimate | Reads as apologetic; `roughly.com` taken; Android library `RoughlyEnoughItems` owns the search |
| Tally | descriptive | Counting, plain | Hugely overloaded (an accounting app, a Go tool, many more) |

Screening, December 2026: GitHub names and npm packages looked up by script, the App Store searched through the web for each, domains through DNS. No calorie or nutrition app named Lagom, Ballpark or Roughly turned up in the searches; *lagom.com* showed no name servers at the time (`.app` and `.io` taken). This is not legal clearance and not a trademark search: the registers (USPTO, EUIPO, WIPO) have not been searched and a lawyer should do that before money is spent on the name.

**Recommendation: Lagom Calorie Counter** (Rasmus, 2026-12-21: the descriptive tail tells a newcomer what it is and keeps it findable, while "Lagom" stays the short name for those who know it). It is the product's idea in a word Rasmus already owns, and it has a built-in pronunciation for Swedes and a one-line explanation for everyone else. The risk to weigh: it is a popular word, so the name will not be unique on its own; the identity (the ring-and-dot icon, the petrol, the serif) has to do that work.

Not yet changed anywhere in the product: the app is still called Calorie Counter in `apps/mobile/app.json`.

**How the name is used** (Rasmus, 2026-12-21): the logo and the app's own screens say only *Lagom*; the app store listing and the GitHub title say *Lagom Calorie Counter*, so a newcomer sees what it is and people who know it can still find it.

## Decisions for Rasmus

1. Does the brief read true? (The agent wrote it from the documents.)
2. Which direction, or which parts of which? (Recommended: A.)
3. The name: Lagom Calorie Counter (Rasmus's proposal), another, or keep the descriptive one for now.
4. Whether to apply the identity to the app once chosen (colour tokens, fonts, icon, splash, name in `app.json`): not started.
