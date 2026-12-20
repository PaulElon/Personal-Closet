// Post-build guard for offline use (code review C2). Fails the build when:
//  - a file the app shell (index.html) or the 3D engine chunk imports statically is not in the service-worker
//    precache (the app would be blank, or the 3D stage stuck, on an offline first launch after install/update);
//  - a heavy lazy library (Spark splats, ONNX runtime, IMG.LY) ends up in the precache;
//  - the precache grows past its budget.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const BUDGET_BYTES = 3.6 * 1024 * 1024;

const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
const precached = new Set([...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]));
if (precached.size === 0) throw new Error('check-build: no precache entries found in dist/sw.js');

const problems = [];
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const base = (html.match(/<script type="module"[^>]*src="([^"]+)"/) ?? [])[1];
if (!base) throw new Error('check-build: no module script in index.html');
// Entry URLs in index.html carry the BASE_PATH prefix; precache URLs are relative to dist/.
const prefix = base.slice(0, base.indexOf('assets/'));
const rel = (u) => (u.startsWith(prefix) ? u.slice(prefix.length) : u.replace(/^\//, ''));

const entries = [...html.matchAll(/<(?:script type="module"[^>]*src|link rel="modulepreload"[^>]*href)="([^"]+)"/g)].map((m) => rel(m[1]));
const engine = readdirSync(join(dist, 'assets')).filter((f) => /^engine-.*\.js$/.test(f));
if (engine.length !== 1) problems.push(`expected one engine-*.js chunk, found ${engine.length}`);

// Static imports only: `import x from "./a.js"`, `import{a}from"./a.js"`, `import"./a.js"`, `export*from"./a.js"`.
const STATIC = /(?:^|[;\n}\s])(?:import|export)\s*(?:[\w$*{}\s,]*?from\s*)?["'](\.\.?\/[^"']+\.js)["']/g;
const seen = new Set();
function walk(file, chain) {
  if (seen.has(file)) return;
  seen.add(file);
  if (!precached.has(file)) problems.push(`not precached but statically imported: ${[...chain, file].join(' -> ')}`);
  const code = readFileSync(join(dist, file), 'utf8');
  for (const m of code.matchAll(STATIC)) walk(posix.normalize(posix.join(posix.dirname(file), m[1])), [...chain, file]);
}
for (const e of entries) walk(e, ['index.html']);
for (const e of engine) walk(`assets/${e}`, ['3D engine']);

for (const f of precached) {
  if (/spark\.module|\/ort|imgly|background-removal/.test(f)) problems.push(`heavy lazy library is precached: ${f}`);
}
let bytes = 0;
for (const f of precached) bytes += statSync(join(dist, f)).size;
if (bytes > BUDGET_BYTES) problems.push(`precache is ${(bytes / 1048576).toFixed(2)} MB, budget ${(BUDGET_BYTES / 1048576).toFixed(1)} MB`);

if (problems.length) {
  console.error('check-build failed:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`check-build: ${seen.size} statically reachable files precached; precache ${precached.size} entries, ${(bytes / 1048576).toFixed(2)} MB`);
