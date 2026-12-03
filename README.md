# The Assertion Store

**Live: https://sjgant80-hub.github.io/assertion-store/**

A store of checked claims. Every source is held by its SHA-256 hash; every claim is checked by a canonical source and
an independent one; known true and false controls test the checkers before every write, and a checker that gets one
wrong is retired and nothing is written. A claim is kept only when two sources back it and none contradicts it;
otherwise it waits, with its reason, and is never deleted. First domain: the 118 chemical elements.

- **Result (sealed before the run):** 344 of 354 claims kept, 10 waiting, 11 of 11 claims passed. See `data/run.json`.
- **How it was made:** `steps/` — what it does, why, the seed, a simulation, the answer.
- **Check it:** `node --test`, `node tools/seal.mjs --check`, `node tools/populate.mjs --check`.

The verdict rule and the reason for a second source draw on Gary W. Floyd, Lumiea Systems Research Division —
ThunderStruck Service LLC — "From GEP Stabilization to Dual-Map Ethical Reasoning," Derivation v0.2. The idea of a
write-gated store of checked assertions comes from Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck
Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026; its
prepare-then-execute write (a hashed learning manifest with zero writes, then the write) lines up with that store's
lifecycle, so a future bridge can read both.

Built by Kar. Supplied by AI Native Solutions. MIT licence, holder Simon Gant.

Powered by the Konomi architecture, created by Thomas Frumkin.
