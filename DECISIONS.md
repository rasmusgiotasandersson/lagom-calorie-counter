# DECISIONS.md

The calls that shape this project, newest first: when, who made the call, what was decided, why, and where the substance and the change live. Who is named: a person; a person, on an agent's proposal; or an agent alone, which a person then ratifies or reverses. The rules are in `.hemvist/AGENTS.md`.

<!-- One line each:
- **YYYY-MM-DD** · Ada, on Claude's proposal · What was decided, in a sentence. Why: the reason that tipped it, in a sentence. → Document section, commit
-->

- **2026-12-12** · Rasmus, on Claude's proposal · Only the weigh-in scatter in calibration adapts to the person (scaled by how surprising their own weigh-ins are, shrunk toward the set value); the other noise settings stay fixed and are documented as guesses where unsourced. Why: the sweep showed a wrong scatter hurts coverage most and is visible in one person's data, while the rest barely matter or cannot be identified from weeks of one person's data. → architecture.md, Calibration and "Where the calibration settings come from"
