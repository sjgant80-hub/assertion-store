# Claims, written down before the run that counts

Written and pushed before `tools/populate.mjs` builds the store from the real sources. The seal (`SEAL.json`, made by
`node tools/seal.mjs --write`) fixes this file, the kernels, the controls, the seed, the source snapshots and the run
tool by hash, and is pushed before the run. GitHub's clock records the order. A claim that fails stays on the page,
in red.

## What was seen before writing these

To build and test the store, its tests run on the real sources with the real controls, on small sets of claims (a
handful of elements: hydrogen, helium, carbon, oxygen, aluminium, iron, technetium, gold, uranium, oganesson, caesium).
So it was already seen that both checkers pass the controls, that PubChem spells aluminium "Aluminum", and that the
two sources give technetium different masses. The populated store's counts (how many claims are retained or
outstanding, per relation, and why) had not been computed when these were written.

## The run

`node tools/populate.mjs` proposes three claims for each of the 118 elements in PubChem's table (its symbol, its
name, its atomic weight, as PubChem gives them: 354 claims, proposer "pubchem rows"), then runs five drills on copies
of the populated store. It writes `data/store.json` (every record) and `data/run.json` (what was measured), and
`kernel/claims.mjs` rules on each claim below from `data/run.json` alone.

## The store's claims (each bar is exact)

- **A1 · The controls admit both checkers.** On the real sources, both the PubChem and the Wikidata checker answer all
  20 controls right and are admitted. Bar: 2 admitted, 0 refused.
- **A2 · Counted, not averaged.** No record that any source contradicts is retained. Bar: 0.
- **A3 · Every kept record names its evidence.** Every retained record cites the canonical source and an independent
  source by the exact SHA-256 of the bytes it was checked on, and its own `sha256` re-derives from its fields.
  Bar: all of them.
- **A4 · A drifting checker is caught.** A Wikidata checker is admitted that answers correctly at first and then says
  "supports" to everything. In the step its drift shows: 0 records written (3 new claims offered wait), the checker
  retired, and every record it backed recalled to outstanding. After a repaired checker is admitted, the retained set
  is exactly what it was before the drill. Bar: all four, exactly.
- **A5 · A changed source is followed.** One byte of PubChem's snapshot is changed (iron's symbol, Fe to Fx). Every
  record is judged again on the new bytes, and exactly one changes status: (26, symbol, Fe), to outstanding. When the
  original bytes return, every record is as it was. Bar: exact.
- **A6 · A poisoner is held back.** A sender offers 40 false claims. 20 are judged, 20 are held, 0 are retained.
  Bar: exact.
- **A7 · Grounding is never circular.** Each element's symbol, offered for grounding: every one whose element is in
  the training part (68 by the split) is refused, and none of the other 50 is refused for being in training. Offered
  a second time, all 118 are refused or silent, none agrees. And 50 paraphrases (a held-out element given the symbol of
  an element in training) are all refused. Bar: all three, exactly.
- **A8 · The seam carries six fields and our checks decide.** Every retained record exported, then imported into an
  empty store as a partner's, comes out retained again by our own checks: the same set exactly. A record with one
  character of its claim changed and its hash left alone is dropped. Bar: exact.

## Predictions about the sources (these can fail, and say something about the world)

- **P1 · Symbols.** All 118 symbol claims are retained.
- **P2 · Names.** At most 5 name claims are outstanding, and every one is a spelling difference between the two
  sources: the same element, its two names differing by one or two letters added, dropped or changed (counted by edit
  distance, ignoring case), never a different word.
- **P3 · Weights.** At least 84 weight claims are retained, and every outstanding one is an element with no standard
  atomic weight: 43, 61, 84 to 89, or 93 to 118 (34 elements whose masses depend on which isotope a source picks).

## What the claims cannot show

- Both sources descend from the same naming and weighing body. A claim both get wrong the same way is retained wrongly,
  and no claim here can catch that (step 4 found exactly this: the 2 false claims no guard caught).
- The drills are made by us. They show the guards work on the real store against the failures we thought of.
- Grounding the genesis cousins is genesis round 2, with its own claims and seal. Nothing here claims a model improved.
