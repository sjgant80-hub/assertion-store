# Step 1 · What the store does

Written first, before step 2, from the build brief "The DSI Bridge" (the parts that describe an assertion store), in
plain words. Nothing here is measured yet.

## In one line

An assertion store keeps **checked claims**. Each claim says where it came from, how it was checked, and whether it is
kept. Nothing gets in unless the checks that guard the store are themselves still working.

## What it holds

One record per claim, and nothing else crosses between two stores:

| field | what it is |
|---|---|
| `claim` | the claim itself, in a fixed shape: a subject, a relation, a value (for example: element 26 · has symbol · Fe) |
| `provenance` | where it came from: the source, the exact bytes of that source fixed by a SHA-256 hash, and where in it |
| `check_method` | how it is checked: a named method that a machine can run again on the same bytes and get the same answer |
| `status` | `provisional` (proposed, not yet judged), `retained` (kept), or `outstanding` (judged, not kept) |
| `confidence` | what the checks found, counted, not averaged (see step 3) |
| `sha256` | the hash of the record's claim, provenance and check method: the record's name |

## What it does with them

1. **Takes proposals.** A claim arrives as `provisional`. It can come from anyone, including our own small models.
2. **Checks each one.** The check method runs on the hashed source. The answer is one of: the source supports the claim,
   the source contradicts it, or the source says nothing about it.
3. **Splits them.** A claim that passes is `retained`. A claim that fails, or that cannot yet be settled, is
   `outstanding`. Outstanding is a real answer, not an error: the store is allowed to say "not known yet".
4. **Guards its own checks.** The store keeps **regression controls**: claims known to be true and claims known to be
   false. Before any write, every check is run on every control. If any control's verdict changes, the store writes
   **nothing** until it is fixed. A broken checker cannot slip a wrong claim in, because the controls catch it first.
5. **Watches its sources.** Every source is held by its hash. If the bytes change, every claim that rests on them goes
   back to `outstanding` until it is checked again.

## What it does not do

- It does not decide what is true in the world. It decides what its sources, read by its checks, support.
- It does not learn in weights. Its memory is the records. A model can be grounded against it; the store is not a model.
- It does not trust another store's verdict. A record that arrives from outside is `provisional` here until our own
  checks pass it.

## The numbers in the brief are not ours

The brief describes another estate's store (546 retained, 56 outstanding of 602). Those are that store's figures. This
repository builds its own store from nothing and claims nothing about that one.
