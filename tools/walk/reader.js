// a stand-in for readers.js: it answers the same messages from the same pages, by the first word of the question, so every way a question can go is walked without the models
let lines = [], open = false, due = 0; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// a question that starts with Held, or First, stays with the small reader until the walk lets one go
const held = [], hold = () => (due > 0 ? due-- : new Promise((r) => held.push(r)));
const show = (l) => ({ id: l.id, quote: l.text, where: l.where, label: l.kept ? 'on the record' : `paragraph ${l.k}`, heading: l.kept || null, text: l.text });
const holds = (q) => lines.filter((l) => l.text.toLowerCase().includes(q.split(':').pop().replace(/[?\s]+/g, ' ').trim().toLowerCase()));
const does = {
  files({ pages }) { lines = pages.flatMap((p) => (p.kept ? p.kept.map(([about, text]) => ({ where: p.where, text, kept: about })) : p.text.split('\n').map((text, k) => ({ where: p.where, text, k: k + 1 })))).map((l, id) => ({ ...l, id })); return { lines: lines.length }; },
  async open({ base }, tell) { if (base.includes('nowhere')) throw new Error('the readers are not at this address (404)'); for (const got of [40e6, 152e6]) { tell({ got, of: 152e6 }); await wait(30); } open = true; return { open }; },
  async look({ question: q }, tell) {
    if (q.startsWith('Crash')) throw new Error('out of memory');
    if (q.startsWith('First')) tell({ read: 2, of: 4 });
    if (/^(Held|First)/.test(q)) await hold();
    if (open) tell({ read: lines.length, of: lines.length });
    const hit = holds(q), rest = lines.filter((l) => !hit.includes(l)), order = q.startsWith('Late') ? [...rest.slice(0, 1), ...hit, ...rest.slice(1)] : [...hit, ...rest];
    return { open, asks: null, lines: lines.length, read: open && !q.startsWith('Blank') ? order.map((l) => ({ id: l.id, agree: hit[0] === l && /^(plain|held|first)/i.test(q) ? 1 : 0, line: show(l) })) : [], order: order.map((l) => l.id), near: [...hit, ...rest].slice(0, 3).map(show) };
  },
  go() { if (held.length) held.shift()(); else due++; },
  read({ question: q, id }) { const yes = holds(q).some((l) => l.id === id) && !q.startsWith('None'); return { verdict: yes ? 'ANSWER' : 'REFUSE', score: yes ? (q.startsWith('Weak') ? 5e5 : q.startsWith('Torn') ? 15e5 : 2e6) : -1e6, line: show(lines[id]) }; },
};
self.onmessage = async ({ data: { id, cmd, args } }) => { try { self.postMessage({ id, ok: true, result: await does[cmd](args, (progress) => self.postMessage({ id, progress })) }); } catch (e) { self.postMessage({ id, ok: false, error: e.message }); } };
