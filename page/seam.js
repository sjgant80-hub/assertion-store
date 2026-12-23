// seam.js — the crossing, as the page does it: seal a claim here, send exactly that record one way, read the far end's
// receipt, compare the hashes, keep the proof. Every decision is made by the seam kernels above; this reads the boxes,
// carries the bytes and draws what came back. The far end by default is this site's own mirror, running apart from the
// page; any address that speaks seam/1 takes its place.
const SEAM_HERE = 'seam/evidence-receipts';
const Z = { witness: null, last: null, crossings: [], mirror: null, worker: null };
const zGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const zSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* a private window keeps nothing */ } };

const EXAMPLES = {
  element: { s: 'element 26', p: 'symbol', o: 'Fe', prov: 'PubChem periodic table', check: 'read row 26 of the table' },
  split: { s: 'element 13', p: 'name', o: 'aluminium', prov: 'a British textbook', check: 'read row 13 of the table' },
  cite: {
    s: 'supplier records', p: 'are retained for', o: '7 years', prov: 'records policy, section 4', check: 'read the cited line',
    source: 'Records policy, section 4.\nSupplier records are retained for 7 years after the contract ends, then destroyed.',
    quote: 'Supplier records are retained for 7 years after the contract ends',
  },
  witness: { file: 'vendor/seam/fixtures/ms-verdict.json', subject: 'vercel/ms index.js' },
  own: { s: '', p: '', o: '', prov: '', check: '' },
};
const BOXES = { s: 'cs', p: 'cp', o: 'co', prov: 'cprov', check: 'ccheck', source: 'csource', quote: 'cquote' };
const fill = (x) => { for (const [k, id] of Object.entries(BOXES)) $(id).value = x[k] ?? ''; };

function useWitness(file, subject) {
  const w = SEAM.readWitness(file);
  if (!w.ok) { $('cfileNote').textContent = `Refused: ${w.why}.`; Z.witness = null; return false; }
  fill({ s: subject || w.claim.s, p: w.claim.p, o: w.claim.o, prov: w.provenance, check: w.check_method });
  Z.witness = file;
  $('cfileNote').textContent = w.kind === 'witness-verdict' ? 'A witness verdict: its anchor was recomputed here and holds.' : 'A witness receipt: read as it stands.';
  return true;
}
async function useExample() {
  const x = EXAMPLES[$('cex').value] || EXAMPLES.own;
  Z.witness = null;
  if (!x.file) { fill(x); $('cfileNote').textContent = 'Nothing loaded.'; return; }
  const file = await getJSON(x.file);
  if (file) useWitness(file, x.subject); else $('cfileNote').textContent = 'Could not fetch the verdict.';
}
async function loadFile() {
  const f = $('cfile').files && $('cfile').files[0];
  if (!f) return;
  let x = null;
  try { x = JSON.parse(await f.text()); } catch { x = null; }
  $('cex').value = 'own';
  Z.witness = null;
  if (x && x.v === SEAM.CROSSING) { $('vtext').value = JSON.stringify(x, null, 1); $('checkBox').open = true; $('cfileNote').textContent = 'A crossing receipt: see "Check a receipt" below.'; await checkReceipt(); return; }
  if (x && SEAM.readWitness(x).ok) { useWitness(x, ''); return; }
  if (x && x.claim && typeof x.claim === 'object') {
    fill({ s: x.claim.s, p: x.claim.p, o: x.claim.o, prov: x.provenance, check: x.check_method, source: x.source, quote: x.quote });
    $('cfileNote').textContent = 'A claim from your file.';
    return;
  }
  $('cfileNote').textContent = 'That file is not a claim, a witness verdict, a witness receipt or a crossing receipt.';
}

const seamInput = () => (Z.witness ? { witness: Z.witness, subject: $('cs').value } : {
  claim: { s: $('cs').value, p: $('cp').value, o: $('co').value }, provenance: $('cprov').value, check_method: $('ccheck').value, source: $('csource').value, quote: $('cquote').value,
});

// flip(text) → the text with the case of its first letter turned over, or null when it has no letter
const flip = (t) => { for (let i = 0; i < t.length; i += 1) { const x = /\d/.test(t[i]) ? null : DRILL.turned(t[i]); if (x !== null) return t.slice(0, i) + x + t.slice(i + 1); } return null; };
const put = (sent, key, was, now) => sent.replace(`"${key}":${JSON.stringify(was)}`, () => `"${key}":${JSON.stringify(now)}`);
// wireFor(how, record, sent) → what this side stands behind, and the bytes that actually go
function wireFor(how, record, sent) {
  if (how === 'char') return { expect: sent, wire: put(sent, 'o', record.claim.o, `${record.claim.o}#`) };
  if (how === 'capital') {
    const k = ['o', 's', 'p'].find((key) => flip(record.claim[key]) !== null);
    return { expect: sent, wire: k ? put(sent, k, record.claim[k], flip(record.claim[k])) : sent };
  }
  if (how === 'swap') {
    const other = SEAM.witness({ claim: { ...record.claim, o: `${record.claim.o} (swapped)` }, provenance: record.provenance, check_method: record.check_method });
    return { expect: sent, wire: other.ok ? SEAM.envelope(other.record) : sent };
  }
  if (how === 'retained') { const claimed = SEAM.envelope({ ...record, status: 'retained' }); return { expect: claimed, wire: claimed }; }
  return { expect: sent, wire: sent };
}
const rewritten = (text) => { try { const r = JSON.parse(text); r.held_as = r.held_as === 'retained' ? 'outstanding' : 'retained'; return JSON.stringify(r); } catch { return text; } };

// the site's own mirror runs outside the page: as this site's service worker where it can, else as a worker of its own
function mirror() {
  if (!Z.mirror) Z.mirror = (async () => {
    try {
      if (!('serviceWorker' in navigator)) return false;
      await navigator.serviceWorker.register('seam-sw.js');
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((ok) => { navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 3000); });
      return !!navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.endsWith('/seam-sw.js');
    } catch { return false; }
  })();
  return Z.mirror;
}
function viaWorker(message) {
  if (!Z.worker) Z.worker = new Worker('seam-sw.js');
  return new Promise((ok, no) => {
    const channel = new MessageChannel(), timer = setTimeout(() => no(new Error('no answer')), 20000);
    channel.port1.onmessage = (e) => { clearTimeout(timer); ok(e.data); };
    Z.worker.postMessage(message, [channel.port2]);
  });
}
// farEnd(to, method, body) → { text, via }: the reply from that address, byte for byte as it came
async function farEnd(to, method, body) {
  if (to === SEAM_HERE && !(await mirror())) return { text: await viaWorker({ method, body }), via: 'a worker of this tab' };
  const init = method === 'POST' ? { method, body, headers: { 'Content-Type': 'text/plain;charset=utf-8' } } : { method };
  const r = await fetch(to, { ...init, cache: 'no-store', signal: AbortSignal.timeout(20000) });
  return { text: await r.text(), via: to === SEAM_HERE ? 'this site\'s service worker' : to };
}
const address = () => $('cto').value.trim() || SEAM_HERE;

const NAMES = {
  reply: 'The reply is whole', signature: 'The signature holds', key: 'The same far end', accepted: 'The far end took it', record: 'The same record hash', bytes: 'The same bytes',
  file: 'The file is untouched', outcome: 'The same outcome again', 'one-record': 'One record, nothing else', hash: 'Its hash recomputed there', 'one-way': 'Held as a proposal first', 'own-check': 'Its own check', refused: 'Refused there',
};
const OUTCOMES = {
  'crossed-and-verified': ['pass', 'Crossed and verified.'], 'not-the-same': ['fail', 'What arrived is not what was sealed.'], refused: ['fail', 'Refused at the far end.'],
  'reply-altered': ['fail', 'The reply was altered on the way back.'], 'key-changed': ['fail', 'Another key answered.'], 'no-reply': ['fail', 'No receipt came back.'], 'not-sent': ['fail', 'Nothing was sent.'],
};
const checkRow = (c) => {
  const soft = c.id === 'own-check' && !c.ok;
  return `<div class="srow ${c.ok ? '' : soft ? 'gold' : 'red'}"><div class="d">${c.ok ? '✓' : soft ? '·' : '✗'}</div><div class="nm"><b>${esc(NAMES[c.id] || c.id)}</b><span>${esc(c.detail)}</span></div></div>`;
};
// whose check is whose: this page's settle first, then what the far end says it did, under its signature
const sideRow = (title, note) => `<div class="srow side"><div class="d"></div><div class="nm"><b>${esc(title)}</b><span>${esc(note)}</span></div></div>`;
const sides = (ours, theirs) => (ours.length ? sideRow('Checked here', 'from the bytes this page sent and the bytes that came back') + ours.map(checkRow).join('') : '')
  + (theirs.length ? sideRow('What the far end says it did', 'inside its signed reply') + theirs.map(checkRow).join('') : '');
const verdictLine = (outcome) => { const [cls, word] = OUTCOMES[outcome] || ['fail', outcome]; return `<span class="${cls}">${word}</span>`; };
const paint = (id, same) => { $(id).className = `box hbox ${same === null ? '' : same ? 'same' : 'differ'}`; };

async function seamCross() {
  const out = $('crossOut'), to = address(), how = $('cbreak').value;
  const made = SEAM.witness(seamInput());
  if (!made.ok) { out.innerHTML = `<span class="fail">Not sealed.</span> ${esc(made.why)}.`; return; }
  const record = made.record, sent = SEAM.envelope(record);
  if (sent === null) { out.innerHTML = '<span class="fail">Not sealed.</span> The record is larger than the contract allows.'; return; }
  const { expect, wire } = wireFor(how, record, sent);
  $('hSent').textContent = record.sha256;
  $('bSent').textContent = `bytes ${SEAM.sha(expect).slice(0, 16)}…`;
  $('hBack').textContent = 'crossing…'; $('bBack').textContent = '';
  paint('boxSent', null); paint('boxBack', null);
  out.innerHTML = 'Crossing…';
  let reply;
  try { reply = await farEnd(to, 'POST', wire); } catch {
    $('hBack').textContent = 'nothing came back';
    out.innerHTML = `<span class="fail">Not crossed.</span> The far end did not answer at ${esc(to)}.`;
    return;
  }
  const text = how === 'reply' ? rewritten(reply.text) : reply.text;
  const pins = zGet('seam.pins', {});
  const res = await SEAM.settle(expect, text, { pin: pins[to] || '' });
  if (res.ok && res.key && !pins[to]) { pins[to] = res.key; zSet('seam.pins', pins); }
  $('forget').hidden = res.outcome !== 'key-changed';
  const got = res.wire && res.wire.received;
  $('hBack').textContent = res.returned || 'no record hash came back';
  $('bBack').textContent = got ? `bytes ${got.slice(0, 16)}…` : '';
  // cyan only for a verified crossing, red where the hashes differ, plain where they match but something else failed
  const same = res.returned !== null && res.returned === record.sha256 && got === SEAM.sha(expect);
  const tone = res.returned === null ? null : res.ok ? true : same ? null : false;
  paint('boxSent', tone); paint('boxBack', tone);
  const theirs = res.reply && Array.isArray(res.reply.checks) ? res.reply.checks : [];
  const held = res.reply ? ` Held there as <b>${esc(res.reply.held_as)}</b>: ${esc(res.reply.why)}.` : '';
  out.innerHTML = `${verdictLine(res.outcome)}${held} <span class="dim">Via ${esc(reply.via)}.</span>`;
  $('crossChecks').innerHTML = sides(res.checks, theirs) || checkRow({ id: 'outcome', ok: false, detail: 'nothing to check' });
  $('wire').textContent = `SENT (${new TextEncoder().encode(wire).length} bytes)\n${wire}\n\nCAME BACK\n${text}`;
  Z.last = SEAM.exportCrossing({ at: new Date().toISOString(), to, sent: expect, reply: res.reply, outcome: res.outcome });
  $('exportDl').disabled = false; $('exportCopy').disabled = false;
  $('exportNote').textContent = 'A receipt you can check again, here or with tools/seam-verify.mjs.';
  Z.crossings = [...Z.crossings, Z.last].slice(-25);
  zSet('seam.crossings', Z.crossings);
  const t = Z.crossings.filter((c) => c.outcome === 'crossed-and-verified').length;
  $('tallyLine').textContent = `This browser: ${Z.crossings.length} sent, ${t} verified.`;
}

const receiptName = () => `seam-receipt-${(Z.last && Z.last.sha256 ? Z.last.sha256 : 'none').slice(0, 12)}.json`;
function download() {
  if (!Z.last) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`${JSON.stringify(Z.last, null, 1)}\n`], { type: 'application/json' }));
  a.download = receiptName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function copy() {
  if (!Z.last) return;
  try { await navigator.clipboard.writeText(JSON.stringify(Z.last, null, 1)); $('exportNote').textContent = 'Copied.'; }
  catch { $('exportNote').textContent = 'The browser kept the clipboard closed: use Download.'; }
}
function forget() {
  const pins = zGet('seam.pins', {});
  delete pins[address()];
  zSet('seam.pins', pins);
  $('forget').hidden = true;
  $('crossOut').textContent = 'Forgotten. The next verified crossing pins the key that answers.';
}

async function readReceiptFile() {
  const f = $('vfile').files && $('vfile').files[0];
  if (f) { $('vtext').value = await f.text(); await checkReceipt(); }
}
async function checkReceipt() {
  const out = $('verifyOut');
  let x = null;
  try { x = JSON.parse($('vtext').value); } catch { x = null; }
  const pins = zGet('seam.pins', {});
  const v = await SEAM.verifyCrossing(x, { pin: (x && typeof x.to === 'string' && pins[x.to]) || '' });
  let more = '';
  const record = v.ok && x.reply && x.reply.record;
  if (record && /source sha256:/.test(record.check_method)) {
    const now = $('vsource').value.trim() ? SEAM.reverifySource(record, $('vsource').value) : null;
    more = `<p>${now === null ? 'Sealed against a source: paste it below to see whether it still reads the same.' : now.ok ? (now.unchanged ? '<span class="pass">The source reads exactly as it did.</span>' : '<span class="fail">The source has changed: the record is demoted to outstanding.</span>') : esc(now.why)}</p>`;
  }
  out.innerHTML = `<p><span class="${v.ok ? 'pass' : 'fail'}">${esc(v.why)}</span>${v.outcome ? ` · that crossing: ${verdictLine(v.outcome)}` : ''}</p>${v.sealed ? `<p><code>${esc(v.sealed)}</code> sealed · <code>${esc(v.returned || 'nothing')}</code> returned</p>` : ''}${v.checks.length ? `<div class="stack">${v.checks.map(checkRow).join('')}</div>` : ''}${more}`;
}

async function askCrossedHere() {
  const res = await SEAM.askCrossed({ s: $('as').value, p: $('ap').value, o: $('ao').value }, Z.crossings);
  const word = { supported: '<span class="pass">Supported.</span>', contradicted: '<span class="fail">Contradicted.</span>', unknown: '<span class="wait">Unknown.</span>' }[res.verdict];
  $('askxOut').innerHTML = `${word} ${res.held} record${res.held === 1 ? '' : 's'} crossed and were retained; only those can answer.`;
}

async function showLedger() {
  const out = $('ledgerOut');
  let body = null;
  try { body = JSON.parse((await farEnd(address(), 'GET')).text); } catch { body = null; }
  if (!body || !Array.isArray(body.receipts)) { out.textContent = 'This far end does not list what it holds.'; return; }
  if (!body.receipts.length) { out.textContent = 'Nothing held yet. Cross a claim first.'; return; }
  out.innerHTML = `<div class="stack">${body.receipts.map((r) => `<div class="srow ${r.held_as === 'retained' ? '' : r.held_as === 'refused' ? 'red' : 'gold'}"><div class="d">·</div><div class="nm"><b>${esc(r.held_as)}</b><span>${r.record ? esc(`${r.record.claim.s} · ${r.record.claim.p} · ${r.record.claim.o}`) : esc(r.why)}</span><span class="dim">${esc(String(r.record_sha256 || '').slice(0, 16))} ${esc(r.at || '')}</span></div></div>`).join('')}</div>`;
}

async function drillHere() {
  const out = $('drillOut');
  out.textContent = 'Attacking: every character of the wire and of the reply, one at a time…';
  await new Promise((ok) => setTimeout(ok, 30));
  let d = null;
  try { d = await DRILL.drill(seamInput()); } catch { d = null; }
  if (!d || !d.ok) { out.textContent = d ? `Nothing to attack: ${d.why}.` : 'This browser could not run the attacks.'; return; }
  out.innerHTML = `<p><b>${n(d.transit.tried)}</b> changes to the bytes on the wire: ${n(d.transit.refused_at_far_end)} refused there, ${n(d.transit.caught_on_return)} caught on return, <b>${d.transit.accepted} got through</b>.</p>`
    + `<p><b>${n(d.reply.tried)}</b> changes to the reply: <b>${d.reply.accepted} accepted</b>. A swapped claim: ${esc(d.swap)}. Another key: ${esc(d.forged.another_key)}. A stripped signature: ${esc(d.forged.signature_removed)}.</p>`
    + `<p>Records sent claiming to be kept already: ${d.promotion.promoted} of ${d.promotion.tried} believed. Claims that never crossed: ${d.never.grounded} of ${d.never.asked} grounded.</p>`;
}

// the receipts above: each from a file in this repository that CI rebuilds or checks again
async function seamNumbers() {
  const d = await getJSON('data/seam/drills.json'), t = await getJSON('data/seam/roundtrip.json');
  if (!d || !t) return ''; // offline or missing: keep the figures already on the page
  const c = d.claim.result, w = d.witness.result, R = [
    [n(c.transit.tried), `changes to the bytes on the wire, one at a time: ${c.transit.accepted} got through`, 'data/seam/drills.json'],
    [n(c.reply.tried), `changes to the far end's reply: ${c.reply.accepted} accepted`, 'data/seam/drills.json'],
    [`${c.promotion.promoted} of ${c.promotion.tried}`, 'records sent claiming to be kept already were believed: each was held as a proposal first', 'data/seam/drills.json'],
    [`${w.accepted} of ${w.tried}`, 'forged figures in a real mutation-gate verdict were accepted: its anchor is recomputed before it crosses', 'data/seam/drills.json'],
    [`${t.reply.record_sha256.slice(0, 8)}…`, 'the hash sealed and the hash returned in a real crossing over HTTP: identical, and the receipt is on file', 'data/seam/roundtrip.json'],
    [`${c.never.grounded} of ${c.never.asked}`, 'claims that never crossed could ground an answer', 'data/seam/drills.json'],
  ];
  return R.map(([a, lab, src]) => `<div class="stat reveal"><div class="n"><span class="now">${esc(a)}</span></div><div class="lab">${esc(lab)}</div><a class="src" href="${src}">receipt ↗</a></div>`).join('');
}

async function seamBoot() {
  const figures = await seamNumbers();
  if (figures) $('seamStats').innerHTML = figures;
  $('cross').addEventListener('click', seamCross);
  $('exportDl').addEventListener('click', download);
  $('exportCopy').addEventListener('click', copy);
  $('forget').addEventListener('click', forget);
  $('verify').addEventListener('click', checkReceipt);
  $('askx').addEventListener('click', askCrossedHere);
  $('ledgerBtn').addEventListener('click', showLedger);
  $('drillBtn').addEventListener('click', drillHere);
  $('cex').addEventListener('change', useExample);
  $('cfile').addEventListener('change', loadFile);
  $('vfile').addEventListener('change', readReceiptFile);
  for (const id of ['cp', 'co', 'cprov', 'ccheck', 'csource', 'cquote']) $(id).addEventListener('input', () => { Z.witness = null; });
  if (window.__baking) return;
  Z.crossings = zGet('seam.crossings', []);
  mirror();
}
