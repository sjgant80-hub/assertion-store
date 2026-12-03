// sha256.test.mjs — the hash every record names its sources by is SHA-256 exactly: the standard vectors, node's own
// crypto on every length across three blocks, text read as UTF-8, bytes taken as given, and nothing else ever throws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sha256, bytesOf } from '../kernel/sha256.mjs';

const node = (b) => createHash('sha256').update(b).digest('hex');

test('the standard vectors', () => {
  assert.equal(sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'), '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  assert.equal(sha256('abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu'), 'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1');
});

test('agrees with node on every length from 0 to 200 bytes, as text and as bytes', () => {
  for (let n = 0; n <= 200; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 131 + n * 7) % 256);
    assert.equal(sha256(bytes), node(bytes), `${n} bytes`);
    const text = Array.from({ length: n }, (_, i) => String.fromCharCode(97 + ((i * 7 + n) % 26))).join('');
    assert.equal(sha256(text), node(text), `${n} characters`);
  }
});

test('text is read as UTF-8', () => {
  for (const s of ['héllo', 'Ωmega 2026', '日本語のテキスト', 'emoji 🙂 ok']) assert.equal(sha256(s), node(Buffer.from(s, 'utf8')), s);
  assert.deepEqual([...bytesOf('é')], [0xc3, 0xa9]);
  const b = new Uint8Array([1, 2, 3]);
  assert.equal(bytesOf(b), b, 'bytes are taken as given');
});

test('anything that is neither text nor bytes is hashed as the empty string, and nothing throws', () => {
  const empty = sha256('');
  for (const x of [undefined, null, 42, {}, [], true, () => 1, 10n, Symbol('s')]) assert.equal(sha256(x), empty);
  assert.equal(sha256([97, 98, 99]), empty, 'an array of numbers is not bytes');
});
