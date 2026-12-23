# seam/1 — one sealed record, one way, and its receipt

What a far end does to take a crossing from [this page](https://sjgant80-hub.github.io/assertion-store/) or from
`node tools/seam-roundtrip.mjs --to <url>`: one request, one reply. Nothing else of the sender crosses.

## The request

`POST` to your address with `Content-Type: text/plain;charset=utf-8`, so no preflight is needed. The body is the
envelope: UTF-8 JSON of at most 16,384 bytes.

```json envelope
{"record":{"check_method":"read row 26 of the table","claim":{"o":"Fe","p":"symbol","s":"element 26"},"confidence":0,"provenance":"PubChem periodic table","sha256":"c158a307ee8066fdd9f12b300d3b7c441628c2d8951dd8385ffa5bed1f4d8cc2","status":"provisional"},"v":"seam/1"}
```

Exactly `v` and `record`. The record has exactly six fields: `claim` (`s`, `p`, `o`), `provenance`, `check_method`,
`status`, `confidence`, `sha256`. Each text is non-empty and at most 2,000 characters; `status` is one of
`provisional`, `retained`, `outstanding`, `spore`; `confidence` is from 0 to 1; `sha256` is 64 lower-case hex.
Refuse anything else: an extra field, a missing one, a second record.

## The record hash

The hash covers what is claimed and where from, not its status: SHA-256, in hex, of the UTF-8 bytes of this JSON,
with the keys in this order and no spaces.

```json identity
{"s":"element 26","p":"symbol","o":"fe","provenance":"PubChem periodic table","check_method":"read row 26 of the table"}
```

`s`, `p` and `o` are trimmed, lower-cased, and each run of white space made one space. `provenance` and
`check_method` are trimmed only. Strings are escaped as JavaScript's `JSON.stringify` escapes them.

**Compute it yourself** from the record that arrived and compare it with the `sha256` sent. If they differ, refuse.

## The one-way rule

Whatever `status` arrives, hold the record as `provisional`. Only your own checker moves it to `retained` or
`outstanding`. A sender cannot promote itself.

## The reply

Status `200` with a JSON object:

| field | what it holds |
|---|---|
| `v` | `"seam-receipt/1"` |
| `wire_sha256` | SHA-256 of the request body, exactly the bytes that arrived |
| `record_sha256` | the record hash **you** computed |
| `match` | `true` when you took the record, `false` when you refused it |
| `held_as` | `provisional`, `retained`, `outstanding`, `spore` or `refused` |
| `why` | one sentence a person can read |
| `record` | the record as you hold it (the six fields, with your `status`), or `null` when refused |
| `receipt_sha256` | SHA-256 of the canonical JSON of every other field (not this one, not `signature`) |
| `signature` | optional: `{"alg":"Ed25519","public_key":"<raw 32 bytes, base64>","sig":"<base64>"}` over the UTF-8 bytes of `receipt_sha256` |

Canonical JSON: keys sorted at every depth, no spaces, strings escaped as `JSON.stringify` does. Use strings,
booleans, integers, `null`, arrays and objects, and write any other number the way JavaScript writes it (`0.5`, `1`,
never `1.0`). Extra fields are allowed and are covered by `receipt_sha256`; the mirror far end also sends
`endpoint`, `received_sha256`, `sender_status`, `verdict`, `stage`, `checks`, `manifest` and `at`.

A refusal is a normal `200` reply with `match: false`, `held_as: "refused"`, a `why`, and `record: null`.

The reply speaks about exactly the bytes sent. It carries your own time and no nonce, so take it over `https`.

## What counts as crossed

The sender says **crossed and verified** only when all of these hold: your reply hash is right; the signature, if
there is one, holds; the key is the one seen before at your address; `match` is true and `held_as` is not `refused`;
`record_sha256` and `record.sha256` equal the hash sealed; and `wire_sha256` equals the hash of the bytes sent.

The sender keeps your key's fingerprint from the first signed reply. After that, another key or no signature at all is
refused.

## Test vectors

For the envelope above:

| what | sha256 |
|---|---|
| the record | `c158a307ee8066fdd9f12b300d3b7c441628c2d8951dd8385ffa5bed1f4d8cc2` |
| the 268 bytes sent | `06a57c7c82c20ce2888f8d1922292c33942aed6f791bc618ba49d3f09e78bf03` |

The smallest reply that settles as crossed and verified:

```json reply
{"v":"seam-receipt/1","wire_sha256":"06a57c7c82c20ce2888f8d1922292c33942aed6f791bc618ba49d3f09e78bf03","record_sha256":"c158a307ee8066fdd9f12b300d3b7c441628c2d8951dd8385ffa5bed1f4d8cc2","match":true,"held_as":"provisional","why":"held as a proposal","record":{"claim":{"s":"element 26","p":"symbol","o":"Fe"},"provenance":"PubChem periodic table","check_method":"read row 26 of the table","status":"provisional","confidence":0,"sha256":"c158a307ee8066fdd9f12b300d3b7c441628c2d8951dd8385ffa5bed1f4d8cc2"},"receipt_sha256":"617dccdbce7cd0955938215b1756304ac8f6e189f69e4babf21ba037cc7adf15"}
```

## Addresses a browser can reach

The page is served over `https`, so your address must be `https`, or `http` on `127.0.0.1` or `localhost`. It must
answer with `Access-Control-Allow-Origin` for the page, and your browser may ask permission before a public page reaches
an address on your own machine or network. For a plain `http` address elsewhere, cross from the command line:

```
node tools/seam-roundtrip.mjs --to http://your-host:port/evidence-receipts
```

`GET` on the same address is optional and lists what you hold, newest first:
`{"v":"seam-ledger/1","receipts":[...]}`.

## A far end to read

[`vendor/seam/farend.mjs`](../vendor/seam/farend.mjs) is a complete far end;
[`tools/seam-server.mjs`](../tools/seam-server.mjs) serves it over HTTP with a checker for element claims.
