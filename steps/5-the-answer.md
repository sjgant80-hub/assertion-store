# Step 5 · Build the answer

Written after steps 1 to 4. The order is in the commit history: the five steps, then the kernels gated, then the claims
and the seal pushed (commit `ea4e631`, seal `353954ebd251`), then the run (commit `8018703`), then the page.

**Live page: https://sjgant80-hub.github.io/assertion-store/**

## What was built

Seven pure kernels, each attacked by the pinned mutation gate (witness v0.7) until every planted bug was caught, with
nothing excused:

| kernel | what it does | planted bugs caught |
|---|---|---|
| `kernel/sha256.mjs` | SHA-256 in plain code, so the browser and CI hash the same bytes the same way | 6 of 6 |
| `kernel/elements.mjs` | the first domain: reads both sources, compares claims, reads plain sentences, splits by subject | 84 of 84 |
| `kernel/store.mjs` | the seed's thirteen rules (G8 and G10 as amended by step 4): step, judge, ground, export, import | 108 of 108 |
| `kernel/claims.mjs` | rules on each claim of `CLAIMS.md` from what the run measured | 102 of 102 |
| `kernel/run.mjs` | the run: builds the store from the sources and makes the five attacks | 57 of 57 |
| `kernel/manifest.mjs` | prepare a write with zero writes and a hashed manifest, then execute it only if the manifest still matches (added after the run) | 20 of 20 |
| `kernel/cost.mjs` | what a person would spend on the same checks (added after the run; not a sealed claim) | 15 of 15 |

Two survivors on the way were equivalent as first written (a boundary the modulus had already ruled out, a swap no
measured number could see). Each was reshaped so that every mutant can be caught, rather than excused.

## The first domain

The 118 chemical elements, three claims each (symbol, name, atomic weight), 354 in all, proposed exactly as PubChem's
periodic table gives them.

- **Canonical source:** PubChem's periodic table (U.S. National Library of Medicine), snapshot hashed in
  `sources/manifest.json`.
- **Independent source:** a Wikidata query (CC0): another publisher, read by another parser.
- **Not used:** NIST's atomic-weight tables, the obvious second source for weights. They are a copyrighted standard
  reference database, so they are not republished here.
- **Controls:** 20 claims written by hand from textbook facts (`controls.json`): for each relation, true ones and
  false ones. Both checkers had to get all 20 right to be admitted, and must again before every write.

Step 4 said the real build would have two independent sources where it could. It has one per relation: the second
candidate was NIST, and it is not ours to republish. So when the one independent checker is retired, the store keeps
nothing until a repaired one is admitted, exactly as the simulation showed.

## The result

The claims were written and sealed before the run; all eleven passed.

- **344 of 354 kept.** Every symbol (118), 116 names, 110 weights.
- **10 wait, each with both sources' words.** Two names are spelled two ways (PubChem's "Aluminum" and "Cesium",
  Wikidata's "aluminium" and "caesium"). Eight weights belong to superheavy elements (106, 108, 109, 110, 112, 114,
  118) and technetium (43), where the two sources give the masses of different isotopes.
- **What "kept" means for a weight.** 34 elements have no standard atomic weight. For 26 of them both sources give the
  same isotope's mass, and the store keeps that agreement. It is agreement on a convention, not a measured average,
  and the page says so.
- **The five attacks, on the real store:** a checker that drifts is retired in the step it shows, with 0 claims
  written and all 344 it backed recalled; a repaired checker brings the same 344 back. One byte changed in PubChem's
  file (iron's symbol) re-judges all 354 and changes exactly one. A poisoner's 40 false claims: 20 judged, 20 held
  back, none kept. Grounding refuses all 68 elements in the training part and all 50 paraphrases, and a held-out
  record grounds once. The seam carries six fields; a fresh store re-derives the same 344 from them; a record bent in
  transit is dropped.
- **145 records light all seven rings:** kept, held out from training, unused. Those are the ones that may check a
  model's answer.

## Prepare, then execute

Added after the run, beside it (the sealed kernels are untouched). The run's batch, prepared on an empty store, gives a
learning manifest with zero writes: 354 requests over 118 subjects, 354 original assertions, 344 retained-provisional,
10 outstanding, 20 controls (`data/manifest.json`). Executed against the same store, sources, tasks and controls, it
writes 354 records; had anything changed in between, it would write nothing. The lifecycle and the field names line up
with the assertion store in Gary W. Floyd's distributed-intelligence work (step 1 says how), so a future bridge can read
both.

## What the checks would cost a person

Added after the run, and not one of the sealed claims. The run's own counts give the work: 748 look-ups to fill this
table (354 claims in two sources, plus the 20 controls in each), and 394 each time one source changes (every record
re-checked against it, then the controls). The wage is the U.S. Bureau of Labor Statistics median hourly wage for
compliance officers, $38.81 (OEWS, 2025), snapshotted and hashed in `costs/`. The one assumption, said as one: 30
seconds for a person to look up one claim in one source. At that, filling the table by hand is 6 h 14 min ($241.92),
and each source update 3 h 17 min ($127.43). The page lets a visitor set their own seconds. No deployment's own saving
has been measured.

## What it does not show

- An error both sources inherit from the same naming and weighing body would be kept. No rule here can catch that.
- The attacks are ours. They show the guards hold against the failures we thought of.
- No model has been grounded against the store yet.

## What comes next

Grounding the genesis cousins against the held-out part is genesis round 2: a build of its own, with its own claims
written and sealed before it runs, in the genesis-seed repository. This store gives it what it needs: 145 records fit
to ground, a split fixed by subject before any model trains, and a refusal for anything circular.
