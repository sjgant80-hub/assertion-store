# Step 3 · Reverse it to the seed

Written after steps 1 and 2, before the simulation (step 4) and before any store code (step 5).

The question: what is the smallest set of rules that, given proposals and sources, grows a store that does everything in
step 1 and survives every risk in step 2? Each rule below exists because a named risk gets through without it. Step 4
tests that, by turning each rule off.

## Where the rules come from

The estate's own frame for this is a paper by Gary W. Floyd:

> Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "From GEP Stabilization to Dual-Map
> Ethical Reasoning," Derivation v0.2.

Three results from it carry straight into a store of claims:

1. **A stable system can stabilise a wrong reference** (its §6 and §27). A store that checks every claim against one
   trusted source will agree with that source every time, including where the source is wrong. Steady agreement is
   evidence of consistency with the source, not evidence that the source is right. So the seed needs an **independent
   second check** and **controls** that test the checkers themselves.
2. **Evidence for and evidence against are kept apart and do not cancel** (its §13: the negative map takes the
   maximum, it is not averaged). One solid contradiction blocks retention, however much supports the claim.
3. **PENDING is an allowed verdict** (its §19: "I don't know" is a real result). When evidence conflicts or is thin,
   the store says so instead of guessing.

The store is the estate's own build, which draws on that paper. The architecture it is built with is Konomi:
Powered by the Konomi architecture, created by Thomas Frumkin.

The idea of a store of checked assertions with gated writes, regression controls and a retained/outstanding split comes
from the brief's description of the assertion store in Gary W. Floyd's distributed-intelligence work:

> Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "NEXUS — Distributed Synthetic
> Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026.

No part of his store, its data or its code is used or copied here. This store is built from nothing.

## The seed, rule by rule

**G1 · The claim has one shape.** `(subject, relation, value)`. A sentence is read into that shape or it is not
accepted. One shape is what lets "the same fact in other words" be seen as the same fact.

**G2 · Every source is held by its hash.** A source is a fixed set of bytes and its SHA-256. A check runs on those
bytes and nothing else. A record names the hash of every source it was checked on.

**G3 · A check has three answers.** For one claim, one source says: *supports*, *contradicts*, or *silent*. Silent is
not support.

**G4 · Each relation has a canonical source and at least one independent source.** The canonical source is where the
claim is re-read (the check that catches a misquote). An independent source is a different publisher, read by a
different parser.

**G5 · The verdict counts, it does not average** (the Dual-Map rule):

| what the checks found | verdict | status |
|---|---|---|
| a source's bytes no longer match the hash the record carries | PENDING | outstanding |
| something contradicts, nothing supports | BLOCK | outstanding |
| something contradicts, something supports | PENDING (conflict) | outstanding |
| the canonical source does not support it | PENDING | outstanding |
| no independent source supports it | PENDING (one source only) | outstanding |
| canonical supports, an independent source supports, nothing contradicts | PASS | retained |

`confidence` is therefore not one number. It is three counts: how many checks supported, contradicted, and were
silent. A number that netted them would let support cancel a contradiction, which G5 forbids.

**G6 · Regression controls, and negative selection.** The store holds claims known to be true and claims known to be
false. A checker is admitted only if it supports every true control and contradicts every false control that it speaks
to. This is how the immune system's thymus works: a cell that attacks the body's own tissue is removed, and so is one
that would let a known invader through. A checker that later flips any control is **retired**.

**G7 · Zero writes until every control passes.** Before any batch is written, every active checker is run on every
control. If any control's verdict has changed, nothing is written. The batch stays provisional.

**G8 · A retired checker takes its verdicts with it.** Every record retained with that checker's support since its last
clean control run is sent back to outstanding and judged again without it. This is the answer to the stable wrong
reference: when a measuring device is found to be off, everything it measured is re-measured.

**G9 · A changed source sends its records back.** When a source's bytes change, every record that cites the old hash
becomes outstanding and is judged again on the new bytes.

**G10 · Hibernate, never delete.** Outstanding records are kept, with the reason. Retired checkers are kept and can come
back only by passing every control again. Nothing is thrown away; it is put to sleep, like a spore.

**G11 · The split is by subject, fixed in advance.** A rule written down before any training decides which subjects
may be trained on. A claim can ground a model's answer only if **no subject it mentions** is in the training part. That
includes a subject named in the value: "element 27 has the symbol Fe" mentions element 26 too, because Fe is element 26.

**G12 · A grounding claim is spent by use.** Each time a held-out record is used to keep a model's answer, it is marked
spent. A spent record never grounds again.

**G13 · The seam carries six fields.** `claim, provenance, check_method, status, confidence, sha256`. A record from
outside arrives as provisional and passes our own checks or stays outstanding: never our status on their say-so, never
theirs on ours. A record whose `sha256` does not match its fields is dropped. Every crossing is counted, and a sender
whose proposals do not verify is held back.

## Nature and the sky, where logic left a gap

Each borrowing is a primitive that can fail, with the failure named:

- **Two vantage points (parallax).** One telescope cannot tell a near small star from a far large one; two positions,
  far apart, can. One source cannot tell a true claim from its own error; two independent sources can.
  *Fails when* the two sources copy the same upstream, so their errors move together. Step 5 says where that is true.
- **The bottom rung (the cosmic distance ladder).** Every distance in the sky rests on a few calibrated stars. If the
  calibration drifts, everything above it drifts with it, so the calibrators are re-checked first. The regression
  controls are the bottom rung, re-checked before every write. *Fails when* the controls are too easy to tell a broken
  checker from a working one.
- **The thymus (negative selection).** Remove a cell that attacks self, and one that lets a known invader through.
  *Fails as autoimmunity* if "self" is drawn too narrowly and every new claim looks foreign: the answer is G10, never
  delete, hold as outstanding.
- **The sealed envelope (a blind trial).** The answer key is opened once. A held-out claim that has been used is
  opened. *Fails when* the envelope leaks in other words: the answer is G11, split by subject, not by sentence.
- **The membrane (endosymbiosis).** The cell's power plant keeps its own genome and trades through fixed carriers
  across a membrane; neither rewrites the other. *Fails as parasitism* if one side takes and returns nothing: the answer
  is G13's count.

## The seven rings

Each record's state is seven yes-or-no guards, one per load-bearing rule:

| ring | prime | lit when | rule |
|---|---|---|---|
| 1 | 2 | every source the record cites still hashes to the hash it carries | G2, G9 |
| 2 | 3 | the canonical source supports the claim | G4 |
| 3 | 5 | an independent source supports the claim | G4, G5 |
| 4 | 7 | nothing contradicts the claim | G5 |
| 5 | 11 | every active checker passed every control at the write | G6, G7, G8 |
| 6 | 13 | no subject the claim mentions is in the training part | G11 |
| 7 | 17 | the record has not been spent | G12 |

The state is written as one number: the product of the primes of the lit rings. Every state is a divisor of
2 × 3 × 5 × 7 × 11 × 13 × 17 = 510510, and it reads back by dividing. A record is retained exactly when rings 1 to 5
are lit (the number divides by 2310). It may ground a model's answer exactly when all seven are lit (the number is
510510).

This is the Konomi fold codec, the same one the estate already uses to write a repository's state over seven rings. It
fits here honestly because the logic produced seven independent guards; the count came from the rules, not from the
codec. It adds one readable number per record and nothing more: it is a lossless way to write seven yes-or-no answers.
Had the rules produced six guards or eight, the codec would have been left out.

## What was left out of the seed, and why

- **A single confidence score.** It would let support cancel a contradiction (G5).
- **Weighted evidence.** The paper weights evidence so a minority view stays visible. A store of fixed sources counts
  each independent source once; nothing is weighted, so nothing can be outweighed.
- **Majority vote between sources.** Two sources against one is still a conflict (PENDING), never a win.
- **Deleting anything.** See G10.

## Amended by step 4

The simulation found that G8 and G10, as written above, let a drifting checker do harm: it can pass a control run by
luck, so "since its last clean run" recalls too little and "comes back by passing every control again" lets it back
in. Both are amended in [step 4](4-simulation.md) and in `seed.json`; the text above is left as it was first written.
