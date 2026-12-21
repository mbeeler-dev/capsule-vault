// Shared helpers for the catalog photo tools.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFEST = path.join(ROOT, 'data', 'figure-image-manifest.json');
export const QUEUE = path.join(ROOT, 'data', 'image-review-queue.json');
export const PROGRESS = path.join(ROOT, 'data', 'image-import-progress.json');
export const OUT_JS = path.join(ROOT, 'js', 'catalog-images.js');
export const FIG_DIR = path.join(ROOT, 'assets', 'figures');
export const WEB_PREFIX = 'assets/figures/';

// Permission statuses. Only USABLE ones are ever shown in the app.
export const PERMS = {
  'own-photo': 'Photo taken by the site owner, free to use',
  'granted': 'Written permission from the rights holder (record it in --note)',
  'cc0': 'Creative Commons Zero / public domain dedication',
  'cc-by': 'Creative Commons Attribution (credit required)',
  'pending': 'Waiting for permission; never displayed',
  'denied': 'Permission refused; never displayed'
};
export const USABLE = new Set(['own-photo', 'granted', 'cc0', 'cc-by']);
export const KINDS = ['primary', 'gallery', 'packaging'];

// Read the three catalog files without executing them: pull out the template strings.
async function block(file, name) {
  const t = await readFile(path.join(ROOT, 'js', file), 'utf8');
  const m = t.match(new RegExp('export const ' + name + '\\s*=\\s*`([\\s\\S]*?)`'));
  if (!m) throw new Error(`Couldn't read ${name} from js/${file}`);
  return m[1].trim().split('\n').filter(Boolean);
}
export async function loadCatalog() {
  const out = new Map();
  for (const l of await block('catalog.js', 'RAW')) { const [id, n, d] = l.split('|'); out.set('b' + id, { id: 'b' + id, name: n, date: d, maker: 'Bandai Spirits', line: 'Dragon Ball' }); }
  for (const l of await block('lines.js', 'OTHER')) { const [id, n, d] = l.split('|'); out.set(id, { id, name: n, date: d, maker: 'Bandai Spirits', line: id.replace(/\d+$/, '').toUpperCase() }); }
  for (const l of await block('thirdparty.js', 'TP')) { const [id, br, n, d] = l.split('|'); out.set('t' + id, { id: 't' + id, name: n, date: d, maker: br, line: 'Dragon Ball (3rd party)' }); }
  return out;
}

export async function readJSON(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw new Error(`${path.relative(ROOT, file)} is not valid JSON: ${e.message}`); }
}
// Write through a temp file so an interrupted run never leaves half a manifest.
export async function writeJSON(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  await writeFile(tmp, JSON.stringify(data, null, 2) + '\n');
  await rename(tmp, file);
}
export const loadManifest = () => readJSON(MANIFEST, { version: 1, updated: null, entries: {} });
export const sha256 = buf => createHash('sha256').update(buf).digest('hex');
export const today = () => new Date().toISOString().slice(0, 10);

// Loose name matching for the review queue: lowercase words, no punctuation.
export const words = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 1);
export function score(query, name) {
  const q = new Set(words(query)), n = words(name);
  if (!q.size || !n.length) return 0;
  const hit = n.filter(w => q.has(w)).length;
  return hit / Math.max(q.size, n.length);
}
export function topMatches(query, catalog, k = 5) {
  return [...catalog.values()].map(f => ({ id: f.id, name: f.name, date: f.date, maker: f.maker, score: +score(query, f.name).toFixed(2) }))
    .filter(m => m.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
}

export function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t.startsWith('--')) { const k = t.slice(2); const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; a[k] = v; }
    else a._.push(t);
  }
  return a;
}
