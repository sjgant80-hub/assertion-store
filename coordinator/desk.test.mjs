// The desk: the page's end of the readers. A stand-in worker shows what it is sent and when; the real one is tried in a browser (tools/try-readers.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { desk, setOf, READERS } from './desk.mjs';

const PAGES = [{ where: 'a.pdf, page 1', text: 'One.' }, { where: 'a.pdf, page 2', text: 'Two.' }];
globalThis.location ??= { href: 'https://site.example/product/' };
// answers: what each command gives back, or a function of (message, worker) that answers in its own time
const stand = (answers = {}) => {
  const made = [], start = () => {
    const w = { sent: [], postMessage(m) { w.sent.push(m); const a = answers[m.cmd]; if (typeof a === 'function') a(m, w); else queueMicrotask(() => w.onmessage({ data: { id: m.id, ok: true, result: a ?? null } })); }, cmds: () => w.sent.map((m) => m.cmd) };
    made.push(w); return w;
  };
  return { made, start };
};

test('a set of pages has one mark: the same for the same names and words in any order, another for any change', async () => {
  const mark = await setOf(PAGES);
  assert.match(mark, /^[0-9a-f]{12}$/); assert.equal(await setOf([...PAGES].reverse()), mark);
  for (const other of [[PAGES[0]], [PAGES[0], { ...PAGES[1], text: 'Two' }], [PAGES[0], { ...PAGES[1], where: 'a.pdf, page 3' }], [...PAGES, PAGES[0]]]) assert.notEqual(await setOf(other), mark);
  assert.equal(await setOf([{ where: 'x', text: 'y' }], async (t) => `<${t}>`), '<x <y>>');
});

test('nothing starts until a question is asked, and the pages are handed over once', async () => {
  const s = stand({ look: { open: false, near: [] }, read: { verdict: 'REFUSE' } }), d = desk({ start: s.start });
  assert.equal(await d.files([]), null); assert.equal(s.made.length, 0);
  const f = await d.files(PAGES);
  assert.deepEqual([f.pages, f.set, f.text('a.pdf, page 2'), f.text('b'), f.list], [2, await setOf(PAGES), 'Two.', undefined, PAGES]); assert.equal(s.made.length, 0);
  assert.deepEqual(await f.look('Who?'), { open: false, near: [] }); assert.deepEqual(await f.read('Who?', 3), { verdict: 'REFUSE' });
  await (await d.files([...PAGES].reverse())).look('Why?');
  const w = s.made[0]; assert.equal(s.made.length, 1); assert.deepEqual(w.cmds(), ['files', 'look', 'read', 'look']);
  assert.deepEqual(w.sent[0].args, { pages: PAGES }); assert.deepEqual(w.sent[2].args, { question: 'Who?', id: 3 }); assert.deepEqual(w.sent[3].args, { question: 'Why?' });
});

test('a question is put to the pages it was asked of, whatever is opened meanwhile', async () => {
  let has = null; const s = stand({ files: (m, w) => { has = m.args.pages.map((p) => p.text).join(' '); setTimeout(() => w.onmessage({ data: { id: m.id, ok: true } }), 2); }, look: (m, w) => w.onmessage({ data: { id: m.id, ok: true, result: has } }), read: (m, w) => w.onmessage({ data: { id: m.id, ok: true, result: has } }) });
  const d = desk({ start: s.start }), a = await d.files(PAGES), b = await d.files([PAGES[0]]);
  assert.deepEqual(await Promise.all([a.look('q'), b.look('q'), a.read('q', 0), a.read('q', 1), b.read('q', 0)]), ['One. Two.', 'One.', 'One. Two.', 'One. Two.', 'One.']);
  assert.deepEqual(s.made[0].cmds(), ['files', 'look', 'files', 'look', 'files', 'read', 'read', 'files', 'read']);
});

test('the record’s lines on other pages go to the readers with the open ones, and are no part of the mark of the pages', async () => {
  const s = stand(), d = desk({ start: s.start }), kept = [{ where: 'b.pdf, page 1', kept: [['A.8.13', 'Backups are tested.'], ['A.5.1', 'The board signs it.']] }], f = await d.files(PAGES, kept);
  assert.deepEqual([f.pages, f.kept, f.set, f.text('b.pdf, page 1'), f.text('a.pdf, page 1')], [2, 2, await setOf(PAGES), 'Backups are tested.\nThe board signs it.', 'One.']); assert.deepEqual(f.list, PAGES);
  await f.look('q'); await (await d.files(PAGES)).look('q'); await (await d.files(PAGES, kept)).look('q');
  assert.deepEqual(s.made[0].cmds(), ['files', 'look', 'files', 'look', 'files', 'look']); assert.deepEqual(s.made[0].sent[0].args.pages, [...PAGES, ...kept]);
  const alone = await d.files([], kept); assert.deepEqual([alone.pages, alone.kept, alone.list], [0, 2, []]); assert.equal((await d.files(PAGES)).kept, 0);
});

test('pages are copied as words: a page that makes its text only when asked is asked here', async () => {
  const s = stand(), d = desk({ start: s.start }); let read = 0;
  await (await d.files([{ where: 'a', get text() { read++; return 'One.'; }, more: () => 1 }])).look('q');
  assert.deepEqual(s.made[0].sent[0].args.pages, [{ where: 'a', text: 'One.' }]); assert.equal(read, 1);
});

test('the page is told of every request the readers make', async () => {
  const s = stand({ open: (m, w) => { for (const f of ['a', 'b']) w.onmessage({ data: { request: `https://site.example/${f}` } }); w.onmessage({ data: { id: m.id, ok: true } }); } }), told = [];
  await desk({ start: s.start, request: (u) => told.push(u) }).open(); assert.deepEqual(told, ['https://site.example/a', 'https://site.example/b']); await desk({ start: s.start }).open();
});

test('the readers open from an address on this site, and say how far they are', async () => {
  const s = stand({ open: (m, w) => { for (const got of [1, 2]) w.onmessage({ data: { id: m.id, progress: { got, of: 2 } } }); w.onmessage({ data: { id: m.id, ok: true, result: { open: true } } }); } }), d = desk({ start: s.start }), seen = [];
  assert.equal(d.isOpen(), false);
  await d.open((p) => seen.push(p.got));
  assert.equal(d.isOpen(), true); assert.deepEqual(seen, [1, 2]); assert.deepEqual(s.made[0].sent[0], { id: 1, cmd: 'open', args: { base: 'https://site.example/privilege/models/' } });
  const t = stand({ open: {} }); await desk({ start: t.start, base: 'https://other.example/m/' }).open(); assert.equal(t.made[0].sent[0].args.base, 'https://other.example/m/');
});

test('what goes wrong in the worker is said, and a worker that stops is started again with the pages', async () => {
  let fail = true;
  const s = stand({ open: {}, look: (m, w) => (fail ? w.onmessage({ data: { id: m.id, ok: false, error: 'not at this address (404)' } }) : w.onmessage({ data: { id: m.id, ok: true, result: 'found' } })), read: (m, w) => { w.onmessage({ data: { id: 999, ok: true } }); w.onerror({ message: 'out of memory', preventDefault() { w.quiet = true; } }); } }), d = desk({ start: s.start });
  const f = await d.files(PAGES); await d.open();
  await assert.rejects(f.look('q'), /not at this address \(404\)/); assert.equal(d.isOpen(), true);
  await assert.rejects(f.read('q', 1), /out of memory/); assert.equal(s.made[0].quiet, true); assert.equal(d.isOpen(), false);
  fail = false; assert.equal(await f.look('q'), 'found'); assert.equal(s.made.length, 2); assert.deepEqual(s.made[1].cmds(), ['files', 'look']);
  const t = stand({ look: (m, w) => w.onerror({}) }); await assert.rejects((await desk({ start: t.start }).files(PAGES)).look('q'), /they could not start here/);
  const never = desk({ start() { throw new Error('blocked here'); } }); await assert.rejects((await never.files(PAGES)).look('q'), /blocked here/); await assert.rejects(never.open(), /blocked here/); assert.equal(never.isOpen(), false);
});

test('whether the readers’ files are in this browser already', async () => {
  const put = (caches) => Object.defineProperty(globalThis, 'caches', { value: caches, configurable: true, writable: true }), d = desk({ start: stand().start }), asked = [];
  const holding = (hit) => ({ has: async (n) => { asked.push(n); return true; }, open: async () => ({ match: async (u) => { asked.push(u); return hit; } }) });
  put(holding({})); assert.equal(await d.kept(), true); assert.deepEqual(asked, ['privilege-models-r4', 'https://site.example/privilege/models/reader-2/reader_int8.3.bin']);
  put(holding(undefined)); assert.equal(await d.kept(), false);
  put({ has: async () => false, open: async () => { throw new Error('it must not make one'); } }); assert.equal(await d.kept(), false);
  put(undefined); assert.equal(await d.kept(), false);
});

test('what the page says of the readers is what the list of their files says', () => {
  const m = JSON.parse(readFileSync(new URL('./models.json', import.meta.url), 'utf8')), all = [m.vocab, ...m.runtime, m.finder, ...m.reader.parts];
  assert.equal(READERS.cache, m.cache); assert.equal(READERS.last, m.reader.parts.at(-1).url); assert.equal(READERS.megabytes, Math.round(all.reduce((t, f) => t + f.bytes, 0) / 1e6));
  assert.ok(all.every((f) => /^[0-9a-f]{64}$/.test(f.sha256) && f.bytes > 0)); assert.equal(m.reader.pin.line, 470000);
});
