# The Assertion Store

**Live: https://sjgant80-hub.github.io/assertion-store/**

**Cross your own claim.** Seal a claim in your browser, send that one record one way to an evidence-and-receipts far
end, and check its signed receipt against your own hash. Both ends show the same hash, or it did not cross. Keep the
receipt; anyone can re-run it. Point the page at your own endpoint by changing one address
([the contract](seam/CONTRACT.md), with test vectors).

A store of checked claims. Every source is held by its SHA-256 hash; every claim is checked by a canonical source and
an independent one; known true and false controls test the checkers before every write, and a checker that gets one
wrong is retired and nothing is written. A claim is kept only when two sources back it and none contradicts it;
otherwise it waits, with its reason, and is never deleted. First domain: the 118 chemical elements.

- **Result (sealed before the run):** 344 of 354 claims kept, 10 waiting, 11 of 11 claims passed. See `data/run.json`.
- **How it was made:** `steps/` — what it does, why, the seed, a simulation, the answer.
- **Check it:** `node --test`, `node tools/seal.mjs --check`, `node tools/populate.mjs --check`.

## The seam

One record goes across: the claim, its provenance, how it is checked, a status, a confidence and a SHA-256 of what it
claims. The far end computes the hash itself, holds the record as a proposal whatever it says about itself, checks it
with its own rules where it can, and signs what it says. The sender counts it crossed only when the signature, the key,
the record hash and the hash of the bytes all match.

| what | where |
|---|---|
| the record, its hash and the one-way guard | `vendor/seam/assertion.mjs` |
| the sender: cite-or-refuse, witness files, the settle, the receipt | `vendor/seam/crossing.mjs` |
| the far end, written apart from the sender | `vendor/seam/farend.mjs`, served as `seam-sw.js` or by `tools/seam-server.mjs` |
| the record: one book of proved lines for each client or company, shared by the products that mount it | `record/record.mjs`, kept by `record/shelf.mjs`, shown by `record/panel.mjs` |
| the coordinator: a question goes to the record, then a small reader, then a deeper one, then a person | rule `coordinator/ladder.mjs`, reading `coordinator/reading.mjs`, on the page `coordinator/box.mjs` |
| the readers in one file, run by every product in its own worker | `coordinator/readers.js`, built by `tools/build-readers.mjs` |
| what the coordinator was held to, on 300 new questions nobody who built it had seen: 12 of 13 claims passed, 1 is red | `coordinator/proof-3/README.md`, the claims, the questions and their audit in `coordinator/proof-3/`, the result in `coordinator/proof-3/run.json`, worked out again by `node tools/coordinator-proof.mjs --check`. Round two, 9 of 12, is in `coordinator/proof-2/`, and round one, 8 of 11, in `coordinator/proof/` |
| the lock: a rule a page gives the browser, so it asks no outside address and runs no script but its own | `page/lock.mjs`, attacked by `tools/lock-walk.mjs` |
| the far end's check for element claims | `kernel/seamstore.mjs` |
| the attacks | `vendor/seam/drill.mjs`, counted in `data/seam/drills.json` |
| the receipt of a real crossing over HTTP | `data/seam/roundtrip.json` |

```
node tools/seam-roundtrip.mjs --to http://your-host:port/evidence-receipts
node tools/seam-verify.mjs data/seam/roundtrip.json
node tools/seam-server.mjs
```

The verdict rule and the reason for a second source draw on Gary W. Floyd, Lumiea Systems Research Division —
ThunderStruck Service LLC — "From GEP Stabilization to Dual-Map Ethical Reasoning," Derivation v0.2. The idea of a
write-gated store of checked assertions comes from Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck
Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026; its
prepare-then-execute write (a hashed learning manifest with zero writes, then the write) lines up with that store's
lifecycle, so a future bridge can read both.

Built by Kar. Supplied by AI Native Solutions. MIT licence, holder Simon Gant.

Powered by the Konomi architecture, created by Thomas Frumkin.

DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
