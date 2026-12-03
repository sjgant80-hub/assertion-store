# Step 4 · Simulate the evolution

Written after step 3 and before any store code. The simulation is [`sim/evolve.mjs`](../sim/evolve.mjs); its full
output is [`sim/result.json`](../sim/result.json), and `node sim/evolve.mjs` makes it again, byte for byte.

**A simulation proves its own assumptions only.** It shows what the seed's rules do in a world built to match those
assumptions. It says nothing about real sources until step 5 measures them. The assumptions are listed at the end.

## The world

100 made-up worlds, each with 90 subjects and 2 relations (180 facts), values 0 to 19. Two sources: a canonical one
that speaks on every fact and is wrong on 6% of them, and an independent one that is silent on 10% and wrong on 6%,
each at random. Proposers have learned mostly from text that agrees with the canonical source, so they repeat its
mistakes. 30 steps, 20 proposals a step. Six true and six false regression controls. A store grows from the seed.

Then four failures are injected, one per run, and each guard of the seed is switched off in turn.

## What it found

Counts are summed over the 100 worlds.

**Healthy growth (no failure injected).** With every guard on, 11,207 true claims retained and **2 false**. Without
the second source, or with evidence averaged instead of counted, **852 false**: the canonical source's mistakes,
repeated by the proposers, retained steadily. That is the stable wrong reference, made visible.

**The cost.** 2,045 true claims stayed outstanding (15%): the independent source was silent or wrong on them. That is
the price of refusing to retain on one source's word, and it is shown, not hidden.

**The 2 false claims no guard catches.** In 3 facts across the 100 worlds, both sources carried the **same** wrong
value. Two vantage points that make the same mistake are one vantage point. No rule in the seed can catch that; only
a source with a different upstream can. Step 5 has to say where its own sources share one.

| injected failure | measure | every guard on | the guard switched off | then |
|---|---|---|---|---|
| circular grounding | groundings that were circular | **0** of 1,965 | split by sentence instead of subject | **1,960 of 2,164** (91%) |
| circular grounding | groundings that reused a spent record | **0** | no spending | **1,194 of 3,159** |
| a drifting checker (10% of calls) | false claims retained | **2** (the shared ones) | no controls | **17** |
| a changed world, sources following | false claims retained | **2** | no hash watch | **519** |
| a poisoner repeating the canonical mistakes | false claims retained | **3** (shared ones) | no second source | **1,100** |
| a poisoner, 300 offers a world | offers judged | **869** of 30,000 | no meter | **7,241** |

Read across one row: the failure, what it costs with the whole seed, and what it costs without the one guard built
for it. Every guard in the seed earned its place against at least one failure. None was idle.

The sentence split is the striking one: with three ways to say each fact and two in three sentences in training, nine
in ten held-out sentences have a sibling the model was trained on. A held-out set built by sentence is almost all
leak. Split by subject, it is none.

## What it changed in the seed

The drift runs found two flaws in the seed **as step 3 wrote it**. Both rules are amended; step 3's text stays as it
was written, with a note.

1. **G10 as written let a broken checker back in by luck.** A drifting checker that says "supports" on 10% of calls
   passes six false controls about half the time (0.9⁶). Under "comes back by passing every control again", it was
   retired and let back in 229 times across the 100 worlds, writing between. **Amended:** the version that was
   retired never comes back. A repaired version is admitted like a new checker, by passing every control.
2. **G8 as written recalled too little.** "What it supported since its last clean control run" assumes the last clean
   run marks when the drift began. A drifting checker can pass a run by luck, so it does not. **Amended:** a retired
   checker's every supported record is judged again without it.

The seed as written, against the seed as amended, on the same 100 drifting worlds:

| rules | false claims retained | retirements |
|---|---|---|
| as step 3 wrote them | **81** | 229 |
| as amended | **2** (the shared ones) | 100 |

Across drift rates from 5% to 50% the amended seed held at 2 every time; the seed as written let through 12 to 81.

**What the amendment costs.** When the only independent checker is retired, everything it vouched for goes back to
outstanding, and the store retains nothing until a repaired checker is admitted (in the traced world: 79 retained,
then 0 for eight steps, then 98). The store goes dark rather than vouch on one source. A store with two independent
sources degrades less. (Corrected after step 5: this sentence first said the real build would have two where it
could. It has one per relation; [step 5](5-the-answer.md) says why.)

## How the store grows

One world, every guard on, retained and outstanding after each step:

| step | 4 | 9 | 14 | 19 | 24 | 29 |
|---|---|---|---|---|---|---|
| retained | 49 | 79 | 92 | 98 | 103 | 106 |
| outstanding | 28 | 46 | 53 | 61 | 64 | 66 |

Growth slows as the proposers repeat what is already held. Outstanding claims are never deleted, and come back when
the evidence changes: in the changed-world runs, 14 outstanding claims were retained again once both sources agreed.

## The assumptions this rests on

- The two sources make their mistakes on different facts, at random. Real sources often copy one upstream; then the
  2 becomes many, and only a third source with its own upstream helps.
- The canonical source speaks on every fact; the independent one is silent on 10%.
- The proposers learned mostly from text that agrees with the canonical source.
- The controls are facts both sources have right, and the world never changes them. A control the world changes would
  halt every write, which is safe, and is why step 5 uses controls fixed by definition.
- A drifting checker answers "supports" on a fixed share of calls, at random, and is repaired after 8 steps.
- When the world changes, the canonical source follows at once and the independent one 8 steps later.
- A paraphrase is the same fact in one of three sentence forms. Nothing here reads real sentences.
- The poisoner knows the canonical source's mistakes and repeats them.
