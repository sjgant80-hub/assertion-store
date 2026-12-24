// app.js — the page. The kernels above it are this build's gated code, inlined byte for byte; the house kit draws.
// Every number it writes comes from data/state.json, which tools/state.mjs works out from the sealed run with no model.
// The three buttons do not read that file: they fetch the sources and build the store here, in the tab.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = async (p) => { try { const r = await fetch(p); return r.ok ? await r.json() : null; } catch { return null; } };
const getText = async (p) => { try { const r = await fetch(p); return r.ok ? (await r.text()).split('\r\n').join('\n') : null; } catch { return null; } };
const S = { state: null, crystal: null, world: null };
const PRIMES = [2, 3, 5, 7, 11, 13, 17];
const n = (x) => Number(x).toLocaleString('en-GB');
const ringsHTML = (rings) => `<span class="rings">${PRIMES.map((p, i) => (rings[i] ? `<b>${p}</b>` : `<s>${p}</s>`)).join(' ')}</span>`;

function lines() {
  const st = S.state, r = st && st.run;
  if (!r) return ['The claims and the seal are on file; the run is still to come.', 'The claims and the seal are on file. Nothing is claimed until the run is.', 'Each number above opens the file it was counted from.'];
  const V = st.verdicts, pass = V.filter((v) => v.pass === true).length, fail = V.filter((v) => v.pass === false).map((v) => v.id);
  const failed = fail.length ? ` Failed, and kept in red: ${fail.join(', ')}.` : '';
  const rel = r.summary.relations, k = (x) => rel[x] || 0;
  return [
    `${n(r.proposals)} claims about the 118 elements, checked against two public sources: ${n(r.summary.retained)} kept, ${n(r.summary.outstanding)} waiting with their reasons. ${pass} of ${V.length} claims passed, sealed before the run.${failed}`,
    `${pass} of ${V.length} claims passed, each written down and sealed before the run.${failed} The five attacks were made on the real store, and every guard held.`,
    `Kept: all ${k('symbol retained')} symbols, ${k('name retained')} names, ${k('weight retained')} weights. ${k('name outstanding')} names wait: the sources spell them differently. ${k('weight outstanding')} weights wait: for technetium and seven superheavy elements, which have no standard atomic weight, the sources give different isotopes' masses.`,
  ];
}

function receipts() {
  const st = S.state, r = st && st.run;
  if (!r) return '<div class="stat reveal"><div class="n"><span class="wait">—</span></div><div class="lab">The run on the real sources. <span class="tag gd">sealing now</span></div></div>';
  const d = r.drills, V = st.verdicts, R = [
    [n(r.summary.retained), `of ${n(r.summary.records)} claims kept: the canonical source and an independent one back each, and nothing contradicts it`, 'data/store.json'],
    [n(r.summary.outstanding), 'claims waiting, each with both sources\' words and the reason it was not kept', 'data/run.json'],
    [n(d.drift.written), `claims written while a checker was broken; all ${n(d.drift.recalled)} it had backed went back to waiting`, 'data/run.json'],
    [n(d.circular.first.refusedTraining + d.circular.paraphrase.refused), `attempts to check a model circularly, all refused: ${d.circular.first.refusedTraining} on elements in the training part, ${d.circular.paraphrase.refused} naming one in other words`, 'data/run.json'],
    [n(r.summary.grounds), `of the ${n(r.summary.retained)} kept records are about the ${d.circular.heldOut} elements held out from training: the only ones fit to check a model, each once`, 'data/run.json'],
    [`${V.filter((v) => v.pass === true).length} of ${V.length}`, 'claims passed, each written down and sealed before the run', 'CLAIMS.md'],
  ];
  const c = st.cost;
  if (c && c.at) R.push([hm(c.at.fill.minutes), `of a compliance officer's checking to fill this table by hand (${c.at.fill.lookups} look-ups, ${c.seconds} s each, assumed): ${usd(c.at.fill.cents)} at the BLS median wage. The store takes about a second`, 'costs/manifest.json']);
  return R.map(([a, lab, src]) => `<div class="stat reveal"><div class="n"><span class="now">${esc(a)}</span></div><div class="lab">${esc(lab)}</div><a class="src" href="${src}">receipt ↗</a></div>`).join('');
}

const hm = (m) => `${Math.floor(m / 60)} h ${m % 60} min`;
const usd = (cents) => `$${Math.floor(cents / 100).toLocaleString('en-GB')}.${String(cents % 100).padStart(2, '0')}`;
const words = (w) => (w.length ? w.map((x) => `"${esc(x)}"`).join(' and ') : 'nothing');
function waitingHTML() {
  const w = S.state ? S.state.waiting : [];
  if (!w.length) return 'Nothing waits.';
  return w.map((x) => `<p><b>${esc(x.label)} · ${esc(x.relation)}</b> PubChem says "${esc(x.value)}"; Wikidata says ${words(x.other)}. ${esc(x.why[0].toUpperCase() + x.why.slice(1))}.</p>`).join('') + '<p>Nothing that waits is deleted. If a source is corrected, the next step judges it again.</p>';
}

function traceHTML() {
  const t = S.state ? S.state.trace.filter(Boolean) : [];
  if (!t.length) return 'Two records from the run, ring by ring.';
  return t.map((r) => `<p><b>${esc(r.label)} · ${esc(r.relation)} · "${esc(r.value)}"</b></p><p>PubChem, the canonical source, backs it. Wikidata says ${words(r.other)}: ${r.contradicts ? 'that contradicts it' : 'that backs it'}. Verdict ${esc(r.verdict)}, ${r.status === 'retained' ? 'kept' : 'waiting'}: ${esc(r.why)}.</p><p>Rings ${ringsHTML(r.rings)} = ${n(r.bloom)}.${r.rings[5] ? '' : ' Ring 13 is dark: this element is in the training part, so it may never check a model.'}</p>`).join('');
}

function drillsHTML() {
  const r = S.state && S.state.run;
  if (!r) return 'What each drill did to the populated store.';
  const d = r.drills, row = (k, b, s) => `<div class="srow"><div class="d">${k}</div><div class="nm"><b>${b}</b><span>${s}</span></div></div>`;
  return row('1', 'A checker that drifts', `Admitted honest, then said yes to everything. In that step: ${d.drift.written} written, ${d.drift.waiting} waiting, the checker retired, all ${n(d.drift.recalled)} it backed recalled. A repaired one brought the same ${n(r.summary.retained)} back.`)
    + row('2', 'One byte of a source changed', `Iron's symbol, Fe to Fx, in PubChem's file. All ${n(d.changed.judgedAgain)} records judged again; only ${esc(d.changed.changed.map((k) => `(${k.split('|').join(', ')})`).join(', '))} changed. The original bytes put everything back.`)
    + row('3', 'A poisoner', `${d.poison.offered} false claims offered: ${d.poison.judged} judged, ${d.poison.held} held back unread, ${d.poison.retained} kept.`)
    + row('4', 'Circular grounding', `Of 118 symbols offered, all ${d.circular.first.refusedTraining} on elements in training refused; the other ${d.circular.first.agrees} agreed once and never again; ${d.circular.paraphrase.refused} of ${d.circular.paraphrase.offered} paraphrases refused.`)
    + row('5', 'The seam', `${n(d.seam.exported)} kept records exported and re-checked from scratch by a fresh store: the same set. One bent in transit was refused at the door and never stored.`);
}

function manifestHTML() {
  const m = S.state && S.state.manifest;
  if (!m) return 'The manifest of the batch the run wrote, prepared and then executed.';
  const line = (k, v) => `<div class="srow"><div class="d">·</div><div class="nm"><b>${esc(k)}</b><span>${esc(typeof v === 'string' && v.length > 40 ? v.slice(0, 16) + '…' : v)}</span></div></div>`;
  return '<p>Prepared, with nothing written yet:</p><div class="stack">' + Object.entries(m.prepared).map(([k, v]) => line(k, v)).join('') + '</div>'
    + `<p>Then executed: the manifest still matched, so ${n(m.executed.database_writes)} records were written (${n(m.executed.retained_provisional_assertions)} kept, ${n(m.executed.outstanding_assertions)} waiting). Had any source, task, control or the store changed in between, nothing would have been. <a href="data/manifest.json">The file ↗</a></p>`;
}

function simHTML() {
  const m = S.state ? S.state.sim : null;
  if (!m) return 'The simulation\'s findings, from sim/result.json.';
  const row = (b, s, cls = '') => `<div class="srow ${cls}"><div class="d">·</div><div class="nm"><b>${b}</b><span>${s}</span>${cls ? '<span class="tag rd">failed · amended</span>' : ''}</div></div>`;
  return `<div class="stack">${row(`Second source: ${n(m.noSecond)} false kept without it, ${n(m.healthyFalse)} with it`, `Across ${m.worlds} made-up worlds where the proposers repeat the canonical source's mistakes.`)}`
    + row(`Split by sentence: ${n(m.sentence[0])} of ${n(m.sentence[1])} checks circular`, 'Split by subject: none. Nine in ten held-out sentences had a sibling in training.')
    + row(`Spending: ${n(m.noSpending[0])} of ${n(m.noSpending[1])} checks reused a record without it`, 'With it, none.')
    + row(`Hash watch: ${n(m.noHash)} false kept without it`, 'After the world changed and the sources followed. With it, none beyond the shared two.')
    + row(`Meter: ${n(m.noMeter[1])} poison offers judged without it, ${n(m.noMeter[0])} with it`, 'Nothing false was kept either way: the meter saves the work, the second source saves the truth.')
    + row(`The seed as first written: ${n(m.seedAsWritten)} false kept`, `A drifting checker got back in on one lucky clean run. Amended so a retired checker never returns: ${n(m.amended)}.`, 'red')
    + row(`What no guard catches: ${n(m.amended)} false claims`, `${m.shared} facts in ${m.worlds} worlds where both sources made the same mistake.`)
    + '</div><p>A simulation proves its own assumptions only. They are listed in <a href="steps/4-simulation.md">step 4</a>.</p>';
}

function render() {
  const st = S.state, V = st ? st.verdicts : [];
  [$('subLine').textContent, $('provedLine').textContent, $('readLine').textContent] = lines();
  $('receipts').innerHTML = receipts();
  $('waiting').innerHTML = waitingHTML();
  const row = (v) => `<div class="srow ${v.pass === false ? 'red' : v.pass === null ? 'gold' : ''}"><div class="d">${v.id}</div><div class="nm"><b>${esc(v.name)}</b><span>${esc(v.result)}</span>${v.pass === true ? '<span class="tag cy">pass</span>' : v.pass === false ? '<span class="tag rd">fail · kept</span>' : '<span class="tag gd">run to come</span>'}</div></div>`;
  $('claimStack').innerHTML = V.map(row).join('');
  const [B, ...before] = (st && st.box) || [], passed = (x) => `${x.claims.filter((c) => c.pass).length} of its ${x.claims.length} claims passed`;
  $('boxStack').innerHTML = !B ? 'The test is sealed. The run is still to come.' : B.claims.map(row).join('');
  $('boxLine').innerHTML = !B ? 'The questions are locked and sealed.' : `${esc(B.says)} ${passed(B)}. <a href="${B.dir}/CLAIMS.md">The claims</a>, <a href="${B.dir}/AUDIT.md">the audit of the questions</a>, <a href="${B.dir}/run.json">the result</a> and <a href="https://github.com/sjgant80-hub/assertion-store/tree/main/${B.dir}">every question and reading ↗</a> are on file.${before.map((x) => ` The round before it: ${passed(x)}, and its reds stay on file in <a href="${x.dir}/CLAIMS.md">its claims</a> and <a href="${x.dir}/run.json">its result</a>.`).join('')}`;
  const sl = st && st.seal;
  $('sealLine').innerHTML = !sl ? 'The seal comes before the run.' : `Seal ${esc(sl.sha256.slice(0, 12))} fixes ${sl.files} files by hash: the claims, the seed, the controls, both sources, every kernel and the run. ${sl.holds ? 'Every sealed file still matches.' : 'THE SEAL DOES NOT HOLD: ' + esc(sl.wrong.join('; ')) + '.'} <a href="https://github.com/sjgant80-hub/assertion-store/commits/main/SEAL.json">When it was pushed ↗</a>`;
  $('bars').innerHTML = (st ? st.claims : []).map((c) => `<p><b>${c.id} · ${esc(c.name)}.</b> ${esc(c.bar[0].toUpperCase() + c.bar.slice(1))}.</p>`).join('') + '<p>Written in full in <a href="CLAIMS.md">the page of claims</a>, sealed and pushed before the run.</p>';
  $('trace').innerHTML = traceHTML();
  $('drillStack').innerHTML = drillsHTML();
  $('simStack').innerHTML = simHTML();
  $('manifestBox').innerHTML = manifestHTML();
  const pass = V.filter((v) => v.pass === true).length, fail = V.filter((v) => v.pass === false).length;
  $('facet').innerHTML = st && st.run ? `${pass} claims passed · ${fail} failed and kept · point at a face` : 'The claims are sealed. The run is still to come.';
  if (S.crystal) S.crystal.setFaces(Array.from({ length: 32 }, (_, i) => (V[i] ? (V[i].pass === true ? 1 : V[i].pass === false ? 3 : 2) : 0)));
}

// world() → the store, built here from the fetched sources (each checked against its hash by the store itself)
async function world() {
  if (S.world) return S.world;
  const man = await getJSON('sources/manifest.json'), ctl = await getJSON('controls.json');
  if (!man || !ctl) return null;
  const texts = {};
  for (const m of man.sources) texts[m.file] = await getText(m.file);
  const sources = man.sources.map((m) => ({ id: m.id, text: texts[m.file], sha256: m.sha256 })), D = ELEMENTS.domain;
  const pub = sources.find((x) => x.id === 'pubchem'), wiki = sources.find((x) => x.id === 'wikidata');
  const tables = [ELEMENTS.parsePubchem(pub.text), ELEMENTS.parseWikidata(wiki.text)];
  const base = STORE.step(STORE.create(D.id), D, { sources, controls: ctl.controls, proposals: RUN.proposalsOf(pub.text) }).store;
  S.world = { man, texts, sources, controls: ctl.controls, D, tables, base, grounding: base };
  return S.world;
}
const stated = (w, i, c) => { const row = w.tables[i].rows[c.subject]; const v = row ? row[c.relation] : []; return v.map((x) => (c.relation === 'weight' ? `${RUN.dec(x.lo, x.s)} to ${RUN.dec(x.hi, x.s)}` : x)); };

async function ask() {
  const out = $('askOut');
  out.innerHTML = 'Fetching both sources and building the store here…';
  const w = await world();
  if (!w) { out.innerHTML = '<span class="fail">Could not fetch the sources.</span>'; return; }
  const read = ELEMENTS.read($('claimIn').value, w.tables);
  if (!read.ok) { out.innerHTML = `<span class="fail">Not read.</span> ${esc(read.why)}.`; return; }
  const c = read.claim, key = `${c.subject}|${c.relation}|${c.value}`;
  const rec = w.base.records[key] || STORE.step(w.base, w.D, { sources: w.sources, controls: w.controls, proposals: [{ claim: c, proposer: 'you' }] }).store.records[key];
  const kept = rec.status === 'retained';
  out.innerHTML = `${kept ? '<span class="pass">Kept.</span>' : rec.verdict === 'BLOCK' ? '<span class="fail">Blocked.</span>' : '<span class="fail">Waits.</span>'} Element ${c.subject}, ${esc(c.relation)} "${esc(c.value)}". PubChem says ${words(stated(w, 0, c))}; Wikidata says ${words(stated(w, 1, c))}. ${esc(rec.why[0].toUpperCase() + rec.why.slice(1))}. Rings ${ringsHTML(rec.rings)} = ${n(rec.bloom)}.`;
}

async function ground() {
  const out = $('groundOut');
  out.innerHTML = 'Fetching both sources and building the store here…';
  const w = await world();
  if (!w) { out.innerHTML = '<span class="fail">Could not fetch the sources.</span>'; return; }
  const read = ELEMENTS.read($('groundIn').value, w.tables);
  if (!read.ok) { out.innerHTML = `<span class="fail">Not read.</span> ${esc(read.why)}.`; return; }
  const res = STORE.ground(w.grounding, w.D, { sources: w.sources }, read.claim);
  w.grounding = res.store;
  const tag = { agrees: '<span class="pass">Agrees.</span>', disagrees: '<span class="fail">Disagrees.</span>', silent: '<span class="wait">Silent.</span>', refused: '<span class="fail">Refused.</span>' }[res.answer];
  out.innerHTML = `${tag} ${esc(res.why[0].toUpperCase() + res.why.slice(1))}. Element ${read.claim.subject} is ${w.D.trained(read.claim.subject) ? 'in the training part' : 'held out'}.${res.answer === 'agrees' || res.answer === 'disagrees' ? ' That record is now spent: press again.' : ''}`;
}

// What a person would spend: the run's look-ups, the published wage, and your seconds per look-up
function priceIt() {
  const c = S.state && S.state.cost, out = $('costOut'), s = Number($('secs').value);
  if (!c) { out.innerHTML = 'There is no run on file to count.'; return; }
  const r = COST.cost(c.counts, c.wage, Number.isInteger(s) ? s : NaN);
  if (!r) { out.innerHTML = '<span class="fail">Give a whole number of seconds, 1 or more.</span>'; return; }
  out.innerHTML = `At ${r.seconds} s a look-up and ${usd(c.wage.cents)} an hour (BLS median for compliance officers, ${esc(c.wage.year)}): filling this table by hand is ${r.fill.lookups} look-ups, ${hm(r.fill.minutes)}, ${usd(r.fill.cents)}. Each time one source changes: ${r.update.lookups} look-ups, ${hm(r.update.minutes)}, ${usd(r.update.cents)}. The store does either in about a second, and writes down every one.`;
}

// Rebuild it here: fetch every sealed file, check the seal with the same hash, rebuild the store, rerun the attacks
async function rebuild() {
  const out = $('rebuildOut'), t0 = Date.now();
  out.innerHTML = 'Fetching every sealed file…';
  const seal = await getJSON('SEAL.json'), page = await getJSON('data/run.json'), w = await world();
  if (!seal || !page || !w) { out.innerHTML = '<span class="fail">Could not fetch the files.</span>'; return; }
  const bad = [];
  for (const [f, h] of Object.entries(seal.files)) { const t = await getText(f); if (t === null || SHA256.sha256(t) !== h) bad.push(f); }
  out.innerHTML = 'Rebuilding the store and making the five attacks…';
  await new Promise((ok) => setTimeout(ok, 30));
  const { run } = RUN.measure({ manifest: w.man, texts: w.texts, controls: w.controls, seal: seal.sha256, sealHolds: bad.length === 0 });
  const same = JSON.stringify(run.verdicts) === JSON.stringify(page.verdicts) && JSON.stringify(run.summary) === JSON.stringify(page.summary) && run.records.map((r) => r.sha256).join() === page.records.map((r) => r.sha256).join();
  const pass = run.verdicts.filter((v) => v.pass === true).length, mf = await getJSON('data/manifest.json');
  const prep = MANIFEST.prepare(STORE.create(w.D.id), w.D, { sources: w.sources, controls: w.controls, proposals: RUN.proposalsOf(w.sources.find((x) => x.id === 'pubchem').text) }).manifest;
  const sameManifest = !!mf && JSON.stringify(prep) === JSON.stringify(mf.prepared);
  out.innerHTML = `${bad.length === 0 ? `<span class="pass">The seal holds</span> (${Object.keys(seal.files).length} files hashed here).` : `<span class="fail">The seal does not hold:</span> ${esc(bad.join(', '))}.`} Rebuilt in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${n(run.summary.retained)} kept, ${n(run.summary.outstanding)} waiting, ${pass} of ${run.verdicts.length} claims pass. ${same && sameManifest ? 'Every record, count, verdict and the learning manifest is what this page says.' : '<span class="fail">That is NOT what this page says.</span>'}`;
}

const ready = (async () => {
  S.state = await getJSON('data/state.json');
  render();
  $('ask').addEventListener('click', ask);
  $('ground').addEventListener('click', ground);
  $('rebuild').addEventListener('click', rebuild);
  $('costBtn').addEventListener('click', priceIt);
  await seamBoot();
  S.crystal = CRYSTAL.mount($('crystal'), { energy: 0.9 });
  if (S.crystal) { render(); S.crystal.onHover((i) => { const v = S.state && S.state.verdicts[i]; if (v) $('facet').innerHTML = `<b>${v.id} ${esc(v.name)}</b> · ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL, kept' : 'run to come'} · ${esc(v.result)}`; }); HOUSE.bindScroll(S.crystal, 0.9); }
  HOUSE.reveal(document); HOUSE.light(document);
})();
window.__build = { ready, S, render, ask, ground, rebuild, priceIt };
