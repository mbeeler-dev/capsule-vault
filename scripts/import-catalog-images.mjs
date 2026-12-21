#!/usr/bin/env node
// Capsule Vault catalog photo importer. Run from the scripts folder:  node import-catalog-images.mjs help
import { readFile, readdir, mkdir, writeFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, MANIFEST, QUEUE, PROGRESS, OUT_JS, FIG_DIR, WEB_PREFIX, PERMS, USABLE, KINDS,
  loadCatalog, loadManifest, readJSON, writeJSON, sha256, today, topMatches, parseArgs } from './lib.mjs';

const HELP = `
Capsule Vault photo importer

  add      --id b12 --file ~/Photos/goku.jpg --permission own-photo --credit "Your Name" [--kind primary|gallery|packaging] [--source URL] [--note TEXT] [--verified]
  batch    --dir ~/Photos/vault --permission own-photo --credit "Your Name" [--verified]
           Files named by figure id are matched exactly: b12.jpg, b12-2.jpg (gallery), b12-box.jpg (packaging).
           Anything else goes to the review queue with its best name matches.
  url      --id b12 --url https://... --permission granted --credit "Maker" --source PAGE [--note "permission email 2026-12-01"] [--kind] [--verified]
  page     --url https://maker.example/product --permission granted --credit "Maker" [--note TEXT]
           Lists the images on a page you have permission to use and adds them to the review queue.
  queue                                  Show items waiting for a match.
  approve  --n 3 --id b12 [--kind primary] [--verified]   Import queue item 3 as figure b12.
  verify   --id b12                      Mark that figure's photos as checked by you (exact release, not a look-alike).
  meta     --id b12 [--edition TEXT] [--variant TEXT] [--product TEXT] [--jan 4573102...]
  remove   --id b12 [--kind gallery]     Remove photos (files and manifest entries).
  report                                 Coverage numbers.
  build                                  Regenerate js/catalog-images.js for the website.

Permission values: ${Object.entries(PERMS).map(([k, v]) => `\n  ${k.padEnd(10)} ${v}`).join('')}
Only own-photo, granted, cc0 and cc-by photos that you have verified ever appear on the site.
`;

let sharp;
async function getSharp() {
  if (sharp) return sharp;
  try { sharp = (await import('sharp')).default; return sharp; }
  catch { die('The image library is missing. In the scripts folder run:  npm install'); }
}
function die(msg) { console.error('✖ ' + msg); process.exit(1); }
const ok = msg => console.log('✔ ' + msg);
const rel = p => path.relative(ROOT, p);

function needPerm(a, { usableOnly = true } = {}) {
  const p = a.permission;
  if (!p || p === true) die('Add --permission (own-photo, granted, cc0, cc-by or pending).');
  if (!PERMS[p]) die(`Unknown permission "${p}". Use one of: ${Object.keys(PERMS).join(', ')}`);
  if (usableOnly && !USABLE.has(p)) die(`"${p}" photos can't be imported. Get permission first, then use granted.`);
  if (p === 'granted' && (!a.note || a.note === true)) die('For granted, record how permission was given with --note (for example "email from maker, 2026-12-01").');
  if ((p === 'granted' || p === 'cc-by') && (!a.credit || a.credit === true)) die('Add --credit with the name to credit.');
  return p;
}
function needId(a, catalog) {
  const id = a.id;
  if (!id || id === true) die('Add --id with the figure id (for example b12, csm3 or tdf034).');
  if (!catalog.has(id)) die(`No figure with id "${id}" in the catalog. Ids never change, so check the spelling.`);
  return id;
}

// Turn one image buffer into a full-size WebP and a thumbnail, both keeping the original shape.
async function process1(buf, id, kind) {
  const S = await getSharp();
  let meta;
  try { meta = await S(buf).metadata(); } catch { throw new Error('not a readable image'); }
  if (!['jpeg', 'png', 'webp', 'heif', 'avif', 'tiff', 'gif'].includes(meta.format)) throw new Error(`unsupported format ${meta.format}`);
  if (!meta.width || meta.width < 200 || meta.height < 200) throw new Error(`too small (${meta.width}x${meta.height}); use at least 200 px`);
  const hash = sha256(buf), short = hash.slice(0, 10);
  const dir = path.join(FIG_DIR, id);
  await mkdir(dir, { recursive: true });
  const full = path.join(dir, `${kind}-${short}.webp`), thumb = path.join(dir, `${kind}-${short}-t.webp`);
  const img = S(buf).rotate();
  const fi = await img.clone().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toFile(full);
  await img.clone().resize({ width: 360, height: 360, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(thumb);
  return { hash, file: WEB_PREFIX + `${id}/${kind}-${short}.webp`, thumb: WEB_PREFIX + `${id}/${kind}-${short}-t.webp`, w: fi.width, h: fi.height };
}

function findHash(man, hash) {
  for (const [id, e] of Object.entries(man.entries)) for (const im of e.images || []) if (im.sha === hash) return { id, im };
  return null;
}
async function dropFiles(im) { for (const f of [im.file, im.thumb]) await rm(path.join(ROOT, f), { force: true }); }

async function importBuf(man, catalog, buf, id, a, extra = {}) {
  const kind = KINDS.includes(a.kind) ? a.kind : (extra.kind || 'primary');
  const dupe = findHash(man, sha256(buf));
  if (dupe) { console.log(`• Skipped: same photo already saved for ${dupe.id} (${dupe.im.kind}).`); return false; }
  const r = await process1(buf, id, kind);
  const f = catalog.get(id);
  const e = man.entries[id] || (man.entries[id] = { id, name: f.name, maker: f.maker, released: f.date, images: [] });
  if (kind === 'primary' || kind === 'packaging') {
    for (const old of e.images.filter(im => im.kind === kind)) await dropFiles(old);
    e.images = e.images.filter(im => im.kind !== kind);
  }
  e.images.push({ kind, file: r.file, thumb: r.thumb, w: r.w, h: r.h, sha: r.hash,
    permission: a.permission, credit: a.credit && a.credit !== true ? String(a.credit) : '', source: extra.source || (a.source && a.source !== true ? String(a.source) : ''),
    note: a.note && a.note !== true ? String(a.note) : '', added: today(),
    status: a.verified ? 'verified' : 'needs-review', verifiedOn: a.verified ? today() : null });
  e.updated = today();
  ok(`${id} ${f.name}: saved ${kind} photo (${r.w}x${r.h})${a.verified ? ', verified' : ', waiting for you to verify'}.`);
  return true;
}

async function saveAll(man) { man.updated = today(); await writeJSON(MANIFEST, man); }

async function fetchBuf(url) {
  let u; try { u = new URL(url); } catch { throw new Error('not a valid URL'); }
  if (u.protocol !== 'https:') throw new Error('only https URLs are accepted');
  const res = await fetch(u, { redirect: 'follow', headers: { 'user-agent': 'CapsuleVaultImporter/1.0 (permission-based import)' } });
  if (!res.ok) throw new Error(`the server answered ${res.status}`);
  const type = res.headers.get('content-type') || '';
  return { buf: Buffer.from(await res.arrayBuffer()), type };
}

const cmds = {
  help() { console.log(HELP); },

  async add(a) {
    const catalog = await loadCatalog(), id = needId(a, catalog); needPerm(a);
    if (!a.file || a.file === true) die('Add --file with the path to the photo.');
    const file = path.resolve(String(a.file).replace(/^~(?=\/)/, process.env.HOME || '~'));
    let buf; try { buf = await readFile(file); } catch { die(`Can't read ${file}`); }
    const man = await loadManifest();
    try { if (await importBuf(man, catalog, buf, id, a)) await saveAll(man); } catch (e) { die(`${path.basename(file)}: ${e.message}`); }
    await cmds.build({ quiet: true });
  },

  async batch(a) {
    const catalog = await loadCatalog(); needPerm(a);
    if (!a.dir || a.dir === true) die('Add --dir with the folder of photos.');
    const dir = path.resolve(String(a.dir).replace(/^~(?=\/)/, process.env.HOME || '~'));
    const files = (await readdir(dir)).filter(f => /\.(jpe?g|png|webp|heic|heif|avif|tiff?)$/i.test(f)).sort();
    const man = await loadManifest(), prog = await readJSON(PROGRESS, { done: {} }), queue = await readJSON(QUEUE, { items: [] });
    let added = 0, queued = 0, skipped = 0, failed = 0;
    for (const name of files) {
      const full = path.join(dir, name);
      let buf; try { buf = await readFile(full); } catch { console.log(`✖ ${name}: can't read`); failed++; continue; }
      const hash = sha256(buf);
      if (prog.done[hash]) { skipped++; continue; }   // resume: finished in an earlier run
      const base = name.replace(/\.[^.]+$/, '');
      // Exact id first (3rd party ids contain dashes), then id + "-box" or "-2".
      let id = catalog.has(base) ? base : null, suf = '';
      if (!id) { const m = base.match(/^(.+)-(box|\d+)$/i); if (m && catalog.has(m[1])) { id = m[1]; suf = m[2].toLowerCase(); } }
      if (id) {
        const kind = suf === 'box' ? 'packaging' : suf ? 'gallery' : 'primary';
        try { if (await importBuf(man, catalog, buf, id, { ...a, kind })) added++; else skipped++; prog.done[hash] = { file: name, id, at: today() }; }
        catch (e) { console.log(`✖ ${name}: ${e.message}`); failed++; }
      } else if (!queue.items.some(q => q.sha === hash)) {
        queue.items.push({ sha: hash, file: full, permission: a.permission, credit: a.credit === true ? '' : a.credit || '', note: a.note === true ? '' : a.note || '', candidates: topMatches(base.replace(/[_-]+/g, ' '), catalog), added: today() });
        prog.done[hash] = { file: name, queued: true, at: today() }; queued++;
      }
      await saveAll(man); await writeJSON(PROGRESS, prog); await writeJSON(QUEUE, queue);  // after every file, so a stop loses nothing
    }
    console.log(`\nBatch done: ${added} imported, ${queued} sent to the review queue, ${skipped} skipped (already done or duplicate), ${failed} failed.`);
    if (queued) console.log('Run  node import-catalog-images.mjs queue  to match the rest.');
    await cmds.build({ quiet: true });
  },

  async url(a) {
    const catalog = await loadCatalog(), id = needId(a, catalog); needPerm(a);
    if (!a.url || a.url === true) die('Add --url with the direct image link.');
    try { const { buf } = await fetchBuf(String(a.url)); const man = await loadManifest(); if (await importBuf(man, catalog, buf, id, a, { source: a.source && a.source !== true ? a.source : a.url })) await saveAll(man); }
    catch (e) { die(`Couldn't import ${a.url}: ${e.message}`); }
    await cmds.build({ quiet: true });
  },

  async page(a) {
    needPerm(a);
    if (!a.url || a.url === true) die('Add --url with the product page.');
    const catalog = await loadCatalog();
    let html; try { const r = await fetchBuf(String(a.url)); if (!/html/.test(r.type)) die('That link is not a web page.'); html = r.buf.toString('utf8'); } catch (e) { die(`Couldn't open the page: ${e.message}`); }
    const base = new URL(String(a.url)); const title = (html.match(/<title[^>]*>([^<]*)/i) || [])[1] || '';
    const urls = new Set();
    for (const m of html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/gi)) urls.add(m[1]);
    for (const m of html.matchAll(/<img[^>]+(?:data-src|src)=["']([^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi)) urls.add(m[1]);
    const queue = await readJSON(QUEUE, { items: [] }); let n = 0;
    for (const u of urls) {
      let abs; try { abs = new URL(u, base).href; } catch { continue; }
      if (!abs.startsWith('https:') || queue.items.some(q => q.url === abs)) continue;
      queue.items.push({ url: abs, source: base.href, permission: a.permission, credit: a.credit === true ? '' : a.credit || '', note: a.note === true ? '' : a.note || '', candidates: topMatches(title, catalog), pageTitle: title.trim(), added: today() }); n++;
    }
    await writeJSON(QUEUE, queue);
    console.log(`${n} image${n === 1 ? '' : 's'} from "${title.trim()}" added to the review queue. Nothing is imported until you approve it.`);
  },

  async queue() {
    const q = await readJSON(QUEUE, { items: [] });
    if (!q.items.length) return console.log('The review queue is empty.');
    q.items.forEach((it, i) => {
      console.log(`\n[${i}] ${it.file || it.url}`);
      console.log(`    permission: ${it.permission}${it.credit ? ' · credit: ' + it.credit : ''}`);
      console.log('    best matches: ' + (it.candidates.length ? it.candidates.map(c => `${c.id} ${c.name} (${c.date}, ${Math.round(c.score * 100)}%)`).join(' | ') : 'none, find the id in the app'));
    });
    console.log('\nApprove one with:  node import-catalog-images.mjs approve --n NUMBER --id FIGURE_ID [--verified]');
  },

  async approve(a) {
    const catalog = await loadCatalog(), id = needId(a, catalog);
    const q = await readJSON(QUEUE, { items: [] }), n = Number(a.n);
    const it = q.items[n]; if (!Number.isInteger(n) || !it) die('No queue item with that number. Run queue to see them.');
    const opts = { ...a, permission: it.permission, credit: it.credit, note: it.note };
    if (!USABLE.has(opts.permission)) die(`That item is marked "${opts.permission}" and can't be imported.`);
    let buf; try { buf = it.file ? await readFile(it.file) : (await fetchBuf(it.url)).buf; } catch (e) { die(`Couldn't load it: ${e.message}`); }
    const man = await loadManifest();
    try { if (await importBuf(man, catalog, buf, id, opts, { source: it.source || '' })) await saveAll(man); } catch (e) { die(e.message); }
    q.items.splice(n, 1); await writeJSON(QUEUE, q);
    await cmds.build({ quiet: true });
  },

  async verify(a) {
    const catalog = await loadCatalog(), id = needId(a, catalog), man = await loadManifest(), e = man.entries[id];
    if (!e || !e.images.length) die(`${id} has no photos yet.`);
    for (const im of e.images) { im.status = 'verified'; im.verifiedOn = today(); }
    e.updated = today(); await saveAll(man); ok(`${id} ${e.name}: ${e.images.length} photo(s) marked verified.`);
    await cmds.build({ quiet: true });
  },

  async meta(a) {
    const catalog = await loadCatalog(), id = needId(a, catalog), man = await loadManifest();
    const f = catalog.get(id), e = man.entries[id] || (man.entries[id] = { id, name: f.name, maker: f.maker, released: f.date, images: [] });
    for (const [k, key] of [['edition', 'edition'], ['variant', 'variant'], ['product', 'productId'], ['jan', 'jan']]) if (a[k] && a[k] !== true) e[key] = String(a[k]).trim();
    if (e.jan && !/^\d{8}(\d{5})?$/.test(e.jan)) die('A JAN / EAN barcode is 8 or 13 digits.');
    e.updated = today(); await saveAll(man); ok(`${id}: details saved.`); await cmds.build({ quiet: true });
  },

  async remove(a) {
    const catalog = await loadCatalog(), id = needId(a, catalog), man = await loadManifest(), e = man.entries[id];
    if (!e) die(`${id} has nothing saved.`);
    const gone = e.images.filter(im => !a.kind || im.kind === a.kind);
    for (const im of gone) await dropFiles(im);
    e.images = e.images.filter(im => !gone.includes(im));
    if (!e.images.length && !e.jan && !e.productId && !e.edition && !e.variant) delete man.entries[id];
    await saveAll(man); ok(`Removed ${gone.length} photo(s) from ${id}.`); await cmds.build({ quiet: true });
  },

  async report() {
    const catalog = await loadCatalog(), man = await loadManifest(), q = await readJSON(QUEUE, { items: [] });
    let verified = 0, review = 0, pending = 0;
    for (const id of catalog.keys()) {
      const ims = (man.entries[id] || {}).images || [];
      if (ims.some(im => im.status === 'verified' && USABLE.has(im.permission))) verified++;
      else if (ims.some(im => im.status === 'needs-review')) review++;
      else if (ims.some(im => im.permission === 'pending')) pending++;
    }
    const total = catalog.size;
    console.log(`Catalog entries:            ${total}
With verified photos:       ${verified} (${(verified / total * 100).toFixed(1)}%)
Photos waiting for verify:  ${review}
Awaiting permission:        ${pending}
In the review queue:        ${q.items.length}
Missing photos:             ${total - verified - review - pending}
Run  node validate-catalog-images.mjs  to check for broken or duplicate files.`);
  },

  async build({ quiet } = {}) {
    const catalog = await loadCatalog(), man = await loadManifest(), out = {};
    for (const [id, e] of Object.entries(man.entries)) {
      if (!catalog.has(id)) continue;
      const good = (e.images || []).filter(im => im.status === 'verified' && USABLE.has(im.permission));
      const pri = good.find(im => im.kind === 'primary') || good[0];
      const r = {};
      if (pri) Object.assign(r, { t: pri.thumb, f: pri.file, w: pri.w, h: pri.h, c: pri.credit || 'Capsule Vault', s: pri.source || '', p: pri.permission,
        g: good.filter(im => im !== pri).map(im => ({ k: im.kind, t: im.thumb, f: im.file, w: im.w, h: im.h, c: im.credit || 'Capsule Vault' })) });
      if (e.jan) r.jan = e.jan; if (e.productId) r.pid = e.productId; if (e.edition) r.ed = e.edition; if (e.variant) r.va = e.variant;
      if (Object.keys(r).length) out[id] = r;
    }
    const n = Object.values(out).filter(r => r.f).length;
    await writeFile(OUT_JS, `// Generated by scripts/import-catalog-images.mjs build. Do not edit by hand.\n// Only verified photos with a usable permission status are listed here.\nexport const IMAGES = ${JSON.stringify(out)};\nexport const IMAGE_STATS = ${JSON.stringify({ verified: n, total: catalog.size, updated: man.updated })};\n`);
    if (!quiet) ok(`Wrote ${rel(OUT_JS)}: ${n} of ${catalog.size} figures have a photo on the site.`);
  }
};

const a = parseArgs(process.argv.slice(2)), cmd = a._[0] || 'help';
if (!cmds[cmd]) die(`Unknown command "${cmd}". Run  node import-catalog-images.mjs help`);
await cmds[cmd](a);
