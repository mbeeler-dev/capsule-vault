#!/usr/bin/env node
// Checks the catalog photo library and writes docs/image-coverage.md.  Run from the scripts folder:  node validate-catalog-images.mjs [--online]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, QUEUE, PERMS, USABLE, KINDS, loadCatalog, loadManifest, readJSON, sha256, parseArgs } from './lib.mjs';

const a = parseArgs(process.argv.slice(2));
const catalog = await loadCatalog(), man = await loadManifest(), queue = await readJSON(QUEUE, { items: [] });
let sharp = null; try { sharp = (await import('sharp')).default; } catch { console.log('• sharp not installed: skipping format checks (run npm install in scripts).'); }

const problems = [], seen = new Map();
let verified = 0, review = 0, pending = 0;
const missing = [], uncertain = [];

for (const [id, e] of Object.entries(man.entries)) {
  if (!catalog.has(id)) problems.push(`${id}: not in the catalog (was it removed or mistyped?)`);
  for (const im of e.images || []) {
    const tag = `${id} ${im.kind}`;
    if (!KINDS.includes(im.kind)) problems.push(`${tag}: unknown kind "${im.kind}"`);
    if (!PERMS[im.permission]) problems.push(`${tag}: unknown permission "${im.permission}"`);
    if (im.permission === 'granted' && !im.note) problems.push(`${tag}: granted without a note saying how permission was given`);
    if (im.status === 'verified' && !USABLE.has(im.permission)) problems.push(`${tag}: verified but permission is "${im.permission}", so it is hidden`);
    for (const f of [im.file, im.thumb]) {
      let buf; try { buf = await readFile(path.join(ROOT, f)); } catch { problems.push(`${tag}: missing file ${f}`); continue; }
      if (f === im.file) {
        const h = sha256(buf);
        if (sharp) { try { const m = await sharp(buf).metadata(); if (m.format !== 'webp') problems.push(`${tag}: ${f} is ${m.format}, expected webp`); } catch { problems.push(`${tag}: ${f} is not a readable image`); } }
        if (seen.has(h)) problems.push(`${tag}: same image as ${seen.get(h)}`); else seen.set(h, tag);
      }
    }
    if (a.online && im.source && /^https:/.test(im.source)) {
      try { const r = await fetch(im.source, { method: 'HEAD', redirect: 'follow' }); if (!r.ok) problems.push(`${tag}: source page answers ${r.status} (${im.source})`); }
      catch { problems.push(`${tag}: source page unreachable (${im.source})`); }
    }
  }
}
for (const [id, f] of catalog) {
  const ims = (man.entries[id] || {}).images || [];
  if (ims.some(im => im.status === 'verified' && USABLE.has(im.permission))) verified++;
  else if (ims.some(im => im.status === 'needs-review')) { review++; uncertain.push(`${id} ${f.name}`); }
  else if (ims.some(im => im.permission === 'pending')) pending++;
  else missing.push(`${id} | ${f.name} | ${f.maker} | ${f.date}`);
}
const total = catalog.size, pctv = (verified / total * 100).toFixed(1);
const md = `# Catalog photo coverage

Generated ${new Date().toISOString().slice(0, 10)} by \`scripts/validate-catalog-images.mjs\`.

| | Count |
|---|---|
| Catalog entries | ${total} |
| Verified photos shown on the site | ${verified} (${pctv}%) |
| Photos waiting for you to verify | ${review} |
| Awaiting permission | ${pending} |
| Items in the review queue (need a match) | ${queue.items.length} |
| Missing photos | ${missing.length} |
| Problems found (broken, duplicate, permission) | ${problems.length} |

## Problems
${problems.length ? problems.map(p => '- ' + p).join('\n') : 'None.'}

## Waiting for verification
${uncertain.length ? uncertain.map(p => '- ' + p).join('\n') : 'None.'}

## Missing photos (${missing.length})
id | name | maker | released
---|---|---|---
${missing.join('\n')}
`;
await writeFile(path.join(ROOT, 'docs', 'image-coverage.md'), md);
console.log(`${total} figures · ${verified} verified (${pctv}%) · ${review} to verify · ${pending} awaiting permission · ${queue.items.length} in queue · ${missing.length} missing · ${problems.length} problem(s)`);
for (const p of problems) console.log('  ✖ ' + p);
console.log('Full list written to docs/image-coverage.md');
process.exit(problems.length ? 1 : 0);
