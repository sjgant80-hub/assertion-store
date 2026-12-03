# Step 2 · Why we need it

Written after step 1 and before step 3.

## The gap it fills

The genesis cousins ([genesis-seed](https://github.com/sjgant80-hub/genesis-seed)) are five small models grown from
one seed file. They teach themselves by keeping the answers most of them agree on. Agreement alone can be an echo: five
minds can agree on the same wrong answer. The only outside check they have today is arithmetic, because code can always
work out whether `37 + 58 = 95`.

So the cousins can only be grounded where a sum can be done. Outside sums, their agreement checks nothing but itself. A
model cannot mark its own homework, and five copies of a habit cannot either.

An assertion store is an outside check that is **not a sum**. It holds claims that were checked against fixed sources by
methods that do not use the cousins. When the cousins agree on a claim, the store can say: our sources support that,
contradict it, or say nothing. That turns agreement into a grounded signal in any area the store covers.

The same organ is the core of other checks the estate needs: a citation checked against a real case list, a figure
checked against an official table. Build the checking once, well, and it can be pointed at a new set of sources.

## Why it must be independent: the prime risk

**Circular grounding.** If the cousins are trained on the store's claims and then "checked" against the same claims,
the check proves only that they remember what they were shown. Any improvement would be an artefact.

The guard: split the store before any cousin trains. One part may be used for training. The other part, the
**held-out slice**, is the only part that may ever be used to ground a cousin's answer. The split is fixed in advance,
by a rule written down, never chosen after seeing results.

Two things make this harder than it first looks, and both shape the seed in step 3:

1. **The same fact in other words.** "Element 26 has the symbol Fe" and "Fe is the symbol of element 26" are two
   sentences and one fact. A split by sentence would put one in training and one in the held-out slice, and the check
   would leak. So the split is made **by subject**: every claim about element 26 sits on the same side.
2. **A held-out claim is spent by use.** Once a held-out claim has been used to keep a cousin's answer, and the cousins
   train on that answer, the claim has reached their weights. Used again, it is circular. So each grounding use is
   counted, and a used claim is moved out of the held-out slice for every later round.

## The other risks the store has to answer

From the brief, each with the guard this build will test:

| risk | what goes wrong | guard |
|---|---|---|
| a stable wrong reference | a source has an error, the checker trusts it, and the store keeps the error steadily, every time | an independent second source, and controls that a broken checker cannot pass |
| a drifting checker | a check starts saying yes to everything, or flips at random | the regression controls run before every write; a checker that flips a control is retired |
| provenance rot | a source changes under its claims | every source is held by its hash; a changed hash sends its claims back to outstanding |
| a poisoned proposal | a false claim crafted to match a known error in one source | one solid contradiction blocks it, however much else supports it |
| parasitism | another party sends many proposals and nothing verifiable comes back | every crossing is counted; a sender whose proposals do not verify is held back |
| interface bloat | the record that crosses grows until it carries each side's insides | the record has six fields and nothing else crosses |
| autoimmunity | the guards reject everything new and nothing gets in | a claim that cannot be settled is kept as outstanding, never deleted, and can be checked again |

## What this build does and does not do about the cousins

This build makes the store and fills it with a first real set of claims. It does not touch the genesis cousins: that
repository belongs to another session. Grounding the cousins against this store is genesis round 2, with its own claims
written down and sealed before it runs.
