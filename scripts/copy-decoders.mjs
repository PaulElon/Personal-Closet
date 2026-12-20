// Copies three.js's Draco + Basis (KTX2) decoders into public/decoders so compressed 3D scans
// load offline from our own origin. Runs automatically before dev/build (see package.json).
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const libs = join(root, 'node_modules/three/examples/jsm/libs');
const out = join(root, 'public/decoders');

mkdirSync(join(out, 'draco'), { recursive: true });
mkdirSync(join(out, 'basis'), { recursive: true });
for (const f of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  cpSync(join(libs, 'draco/gltf', f), join(out, 'draco', f));
}
for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
  cpSync(join(libs, 'basis', f), join(out, 'basis', f));
}
console.log('Copied 3D decoders to public/decoders');
