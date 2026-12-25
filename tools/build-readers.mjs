// build-readers.mjs — the readers' worker as one file, coordinator/readers.js: the kernels it stands on, each byte for byte in a scope of its own (only its import and export words changed), then worker.mjs.
//   node tools/build-readers.mjs                      writes coordinator/readers.js from what is here
//   node tools/build-readers.mjs --models <folder>    first makes coordinator/models.json again: the readers' files as they are in that folder (privilege/models), each with its size and SHA-256
//   node tools/build-readers.mjs --check              CI: readers.js is this build exactly
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';

const LF = (s) => s.split('\r\n').join('\n'), OUT = 'coordinator/readers.js', LIST = 'coordinator/models.json', START = 'coordinator/worker.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** scopes(start, read) → the modules start stands on, each once, those it needs before it */
export function scopes(start, read) {
  const order = [], seen = new Map();
  const visit = (file) => {
    if (seen.has(file)) return seen.get(file);
    const name = `M${seen.size}_${posix.basename(file, '.mjs')}`; seen.set(file, name);
    const names = [], from = (spec) => visit(posix.normalize(posix.join(posix.dirname(file), spec)));
    const code = LF(read(file)).split('\n').map((l) => {
      let m = l.match(/^import\s+\{([^}]*)\}\s+from\s+'([^']+)';\s*$/);
      if (m) return `const { ${m[1].split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/^(\w+)\s+as\s+(\w+)$/, '$1: $2')).join(', ')} } = ${from(m[2])};`;
      m = l.match(/^import\s+\*\s+as\s+(\w+)\s+from\s+'([^']+)';\s*$/); if (m) return `const ${m[1]} = ${from(m[2])};`;
      m = l.match(/^import\s+(\w+)\s+from\s+'([^']+)';\s*$/); if (m) return `const ${m[1]} = ${from(m[2])}.default;`;
      if (/^import\b/.test(l)) throw new Error(`${file}: cannot read the import ${l}`);
      m = l.match(/^export (?:async )?(?:function\*?|const|let|class) (\w+)/); if (m) { names.push(m[1]); return l.replace(/^export /, ''); }
      if (l.startsWith('export default ')) { names.push('default: _default'); return l.replace(/^export default /, 'const _default = '); }
      if (/^export\b/.test(l)) throw new Error(`${file}: cannot read the export ${l}`);
      return l;
    }).join('\n').trimEnd();
    order.push({ file, name, code, names }); return name;
  };
  visit(start);
  return order;
}

export function build(read) {
  const list = JSON.parse(read(LIST)), all = scopes(START, read), own = all.pop();
  const parts = all.map((m) => `// ${m.file}\nconst ${m.name} = (() => {\n${m.code}\nreturn { ${m.names.join(', ')} };\n})();`);
  return `// readers.js — built by tools/build-readers.mjs from coordinator/worker.mjs and the kernels it stands on. Do not edit it.\n${parts.join('\n\n')}\n\n// ${own.file}\nconst MODELS = ${JSON.stringify(list)};\n${own.code}\n`;
}

// the folder of the deeper reader in charge. The one it was schooled from stays in reader/, where the privilege page uses it
export const READER = 'reader-2';
/** listOf(folder) → the readers' files: where each is under the folder, its size, its SHA-256; a model in parts names them all, and what they make */
export function listOf(folder) {
  const one = (url) => { const b = readFileSync(`${folder}/${url}`); return { url, bytes: b.length, sha256: sha(b) }; }, pin = JSON.parse(readFileSync(`${folder}/${READER}/pin.json`, 'utf8'));
  return {
    v: 'coordinator-models/1', cache: 'privilege-models-r4', vocab: one('colbert/vocab.txt'), runtime: ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'].map((f) => one(`colbert/ort/${f}`)),
    finder: one('colbert/model_int8.onnx'), reader: { url: `${READER}/${pin.file}`, bytes: pin.bytes, sha256: pin.sha256, parts: pin.parts.map((p) => one(`${READER}/${p.file}`)), pin: { readout: pin.readout, line: pin.line } },
  };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/build-readers.mjs')) {
  const read = (f) => readFileSync(f, 'utf8'), at = process.argv.indexOf('--models');
  if (at > 0) writeFileSync(LIST, JSON.stringify(listOf(process.argv[at + 1]), null, 1) + '\n');
  const made = build(read);
  if (process.argv.includes('--check')) { if (LF(read(OUT)) !== made) { console.error('coordinator/readers.js is not what tools/build-readers.mjs makes'); process.exit(1); } console.log('readers.js is its build exactly'); } else { writeFileSync(OUT, made); console.log(OUT, made.length, 'characters'); }
}
