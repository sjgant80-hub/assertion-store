// fetch.mjs — take a snapshot of each source and record its hash. The store's checks run on these bytes and nothing
// else; a record names the hash of every source it was checked on. Fetching is not judging: no claim is checked here.
//   node tools/fetch.mjs            fetch every source not yet on file, write sources/manifest.json
//   node tools/fetch.mjs --check    re-fetch each source and say whether its bytes have changed (provenance rot)
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const AGENT = 'assertion-store-fetch/1.0 (public data snapshot)';
const WIKIDATA_QUERY = 'SELECT ?item ?n ?symbol ?name ?amount ?lower ?upper ?unit WHERE { ?item wdt:P31 wd:Q11344 ; wdt:P1086 ?n ; wdt:P246 ?symbol ; rdfs:label ?name . FILTER(LANG(?name) = "en") FILTER(?n <= 118) OPTIONAL { ?item p:P2067 ?st . ?st a wikibase:BestRank ; psv:P2067 ?node . ?node wikibase:quantityAmount ?amount ; wikibase:quantityUnit ?unit . OPTIONAL { ?node wikibase:quantityLowerBound ?lower } OPTIONAL { ?node wikibase:quantityUpperBound ?upper } } } ORDER BY ?n';

export const SOURCES = [
  {
    id: 'pubchem', file: 'sources/pubchem-periodic-table.json', publisher: 'PubChem, National Center for Biotechnology Information, U.S. National Library of Medicine',
    url: 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON', method: 'GET',
    terms: 'NCBI places no restrictions on the use or distribution of the data in its databases (NCBI website and data usage policies); cite PubChem.',
  },
  {
    id: 'wikidata', file: 'sources/wikidata-elements.json', publisher: 'Wikidata, Wikimedia Foundation (community-edited)',
    url: 'https://query.wikidata.org/sparql', method: 'POST', query: WIKIDATA_QUERY,
    terms: 'Wikidata structured data is released under CC0 1.0 (public domain dedication).',
  },
];

async function get(s) {
  const opt = s.method === 'POST'
    ? { method: 'POST', headers: { 'User-Agent': AGENT, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(s.query) }
    : { headers: { 'User-Agent': AGENT } };
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(s.url, opt); if (r.ok) return Buffer.from(await r.arrayBuffer()); } catch { /* try again */ }
    await new Promise((ok) => setTimeout(ok, 3000));
  }
  throw new Error(`${s.id}: could not fetch ${s.url}`);
}
const sha = (b) => createHash('sha256').update(b).digest('hex');

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/fetch.mjs')) {
  mkdirSync('sources', { recursive: true });
  const manifest = existsSync('sources/manifest.json') ? JSON.parse(readFileSync('sources/manifest.json', 'utf8')) : { v: 'assertion-store/sources/1', sources: [] };
  for (const s of SOURCES) {
    const had = manifest.sources.find((m) => m.id === s.id);
    if (process.argv.includes('--check')) {
      if (!had) { console.log(`${s.id}: not on file`); continue; }
      const now = sha(Buffer.from((await get(s)).toString('utf8').replace(/\r\n/g, '\n'), 'utf8'));
      console.log(`${s.id}: ${now === had.sha256 ? 'unchanged since ' + had.fetched : 'CHANGED since ' + had.fetched + ' (was ' + had.sha256.slice(0, 12) + ', now ' + now.slice(0, 12) + ')'}`);
      continue;
    }
    if (had) { console.log(`${s.id}: on file (${had.sha256.slice(0, 12)}), not fetched again`); continue; }
    const raw = await get(s), text = raw.toString('utf8'), lf = text.replace(/\r\n/g, '\n'), bytes = Buffer.from(lf, 'utf8');
    writeFileSync(s.file, bytes);
    const entry = { id: s.id, file: s.file, publisher: s.publisher, url: s.url, method: s.method, ...(s.query ? { query: s.query } : {}), fetched: new Date().toISOString(), bytes: bytes.length, sha256: sha(bytes), lineEnds: lf === text ? 'as fetched' : 'CR LF made LF before hashing', terms: s.terms };
    manifest.sources.push(entry);
    console.log(`${s.id}: ${bytes.length} bytes, sha256 ${entry.sha256.slice(0, 12)}`);
  }
  if (!process.argv.includes('--check')) writeFileSync('sources/manifest.json', JSON.stringify(manifest, null, 1) + '\n');
}
