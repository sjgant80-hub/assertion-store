// page-claims.mjs — read a page's claims OUTSIDE a browser, through the very same emitter the page uses.
// It builds the smallest possible stand-in for the DOM the emitter asks for (.stat/.win cards, and inside each a
// .n/.lab/.wn/.wl and an a.src), so what is verified here is the real kernel, not a second copy of its rules.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { claimsOn, seal, envelopeOf } from '../seam/emit.mjs';
import { shape, identityText, digest } from '../vendor/seam/farend.mjs';

const sha = async (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const strip = (h) => String(h).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

// every <div class="... stat ..."> or "... win ..." block, balanced by depth
function cards(html) {
  const out = [];
  const open = /<(div|a)\b[^>]*class="([^"]*)"[^>]*>/gi;
  let m;
  while ((m = open.exec(html)) !== null) {
    const cls = m[2].split(/\s+/);
    if (!cls.includes('stat') && !cls.includes('win')) continue;
    // walk forward counting the same tag to find this element's end
    const tag = m[1].toLowerCase();
    const re = new RegExp(`<${tag}\\b|</${tag}>`, 'gi');
    re.lastIndex = m.index + m[0].length;
    let depth = 1, end = html.length, t;
    while ((t = re.exec(html)) !== null) {
      if (t[0][1] === '/') { depth -= 1; if (depth === 0) { end = t.index; break; } } else depth += 1;
    }
    out.push(html.slice(m.index + m[0].length, end));
  }
  return out;
}

const inner = (frag, cls) => {
  const re = new RegExp(`<(span|div|p|b)\\b[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>([\\s\\S]*?)</\\1>`, 'i');
  const m = re.exec(frag);
  return m === null ? null : { textContent: strip(m[2]) };
};
const srcOf = (frag) => {
  const m = /<a\b[^>]*class="[^"]*\bsrc\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i.exec(frag);
  if (m === null) return null;
  const h = /href="([^"]*)"/i.exec(m[0]);
  return { textContent: strip(m[1]), getAttribute: () => (h ? h[1] : ''), href: h ? h[1] : '' };
};

export function docOf(html) {
  const list = cards(html).map((frag) => ({
    querySelector: (s) => ({ '.n .now': inner(frag, 'now'), '.n': inner(frag, 'n'), '.lab': inner(frag, 'lab'), '.wn': inner(frag, 'wn'), '.wl': inner(frag, 'wl'), 'a.src': srcOf(frag) }[s] ?? null),
  }));
  return { querySelectorAll: () => list };
}

/** verify(file) → what the page claims, and whether every record it seals is one the far end accepts. */
export async function verify(file) {
  const html = readFileSync(file, 'utf8');
  const claims = claimsOn(docOf(html));
  const records = [];
  let shaped = 0, rehashed = 0;
  for (const c of claims) {
    const r = await seal(c, sha);
    records.push(r);
    const body = envelopeOf(r);
    if (shape(JSON.parse(body)) === null) shaped += 1;
    if (await digest(new TextEncoder().encode(identityText(r))) === r.sha256) rehashed += 1;
  }
  return { file, claims: claims.length, shaped, rehashed, accepted: claims.length > 0 && shaped === claims.length && rehashed === claims.length, records };
}

if (process.argv[1] && process.argv[1].endsWith('page-claims.mjs')) {
  const r = await verify(process.argv[2]);
  console.log(JSON.stringify({ file: r.file, claims: r.claims, shaped: r.shaped, rehashed: r.rehashed, accepted: r.accepted }, null, 1));
  for (const x of r.records.slice(0, 3)) console.log('  ' + x.sha256.slice(0, 16) + '  ' + x.claim.o + '  ←  ' + x.provenance.slice(0, 60));
}
