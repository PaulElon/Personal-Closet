// Generates E2E test fixtures: garment "photos" (JPEG, plain backgrounds like a real flat-lay) and a
// small mannequin GLB. Usage: node scripts/make-fixtures.mjs  (outputs committed under tests/e2e/fixtures)
import { chromium } from '@playwright/test';
import { Document, NodeIO } from '@gltf-transform/core';
import * as THREE from 'three';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const out = join(dirname(fileURLToPath(import.meta.url)), '../tests/e2e/fixtures');
mkdirSync(out, { recursive: true });

// ---------- garment photos ----------
const shapes = {
  tshirt: 'M36 14 22 20 8 36l12 9 8-7v48h44V38l8 7 12-9-14-16-14-6c-2 6-8 10-14 10s-12-4-14-10Z',
  jeans: 'M28 8h44l6 82H58l-8-56-8 56H22l6-82Z',
  sneaker: 'M10 52c0-8 6-12 12-12h12l14 10c6 4 14 5 22 6 10 1 18 6 18 14v6H10V52Z',
  hoodie: 'M34 15 22 20 12 31 6 80l10 3 9-38v41h50V44l9 38 10-2-6-49-10-12-12-5c0-5-6-10-16-10S34 9 34 15Z',
  dress: 'M38 8h6c0 6 3 10 6 10s6-4 6-10h6c0 8 2 14 6 18l-6 12 20 52H18l20-52-6-12c4-4 6-10 6-18Z',
  cap: 'M18 64c0-20 14-34 32-34s32 14 32 34H18Z'
};
const photos = [
  ['photo-navy-tshirt.jpg', 'tshirt', '#1f2a44', '#ebe8e2'],
  ['photo-blue-jeans.jpg', 'jeans', '#3d5a80', '#efece6'],
  ['photo-white-sneakers.jpg', 'sneaker', '#f4f4f2', '#cfd3d8'],
  ['photo-red-hoodie.jpg', 'hoodie', '#b3262b', '#e9e6df'],
  ['photo-green-dress.jpg', 'dress', '#2f6b4a', '#ece9e3'],
  ['photo-black-cap.jpg', 'cap', '#1a1a1a', '#e7e3dc']
];

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 900, height: 1125 }, deviceScaleFactor: 1 });
for (const [file, shape, color, bg] of photos) {
  await page.setContent(`
    <html><body style="margin:0;background:${bg}">
      <svg viewBox="0 0 100 100" width="900" height="1125" preserveAspectRatio="xMidYMid meet" style="display:block">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="${color}" stop-opacity="1"/>
            <stop offset="1" stop-color="${color}" stop-opacity="0.82"/>
          </linearGradient>
          <filter id="s"><feDropShadow dx="0.6" dy="1.2" stdDeviation="1.2" flood-opacity="0.25"/></filter>
        </defs>
        <g transform="translate(10 12) scale(0.8)"><path d="${shapes[shape]}" fill="url(#g)" filter="url(#s)"/></g>
      </svg>
    </body></html>`);
  await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 88 });
  console.log('wrote', file);
}
await browser.close();

// ---------- mannequin GLB ----------
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('scene');
const material = doc.createMaterial('skin').setBaseColorFactor([0.83, 0.82, 0.8, 1]).setRoughnessFactor(0.6);

function addMesh(name, geometry, position) {
  geometry.translate(...position);
  const g = geometry.index ? geometry : geometry.toNonIndexed();
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.position.array)).setBuffer(buffer);
  const nor = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.normal.array)).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setMaterial(material);
  if (g.index) prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.index.array)).setBuffer(buffer));
  const mesh = doc.createMesh(name).addPrimitive(prim);
  scene.addChild(doc.createNode(name).setMesh(mesh));
}
addMesh('torso', new THREE.CapsuleGeometry(0.17, 0.45, 8, 24), [0, 1.15, 0]);
addMesh('head', new THREE.SphereGeometry(0.11, 24, 16), [0, 1.66, 0]);
for (const s of [-1, 1]) {
  addMesh(`leg${s}`, new THREE.CapsuleGeometry(0.065, 0.75, 6, 16), [s * 0.09, 0.45, 0]);
  addMesh(`arm${s}`, new THREE.CapsuleGeometry(0.045, 0.55, 6, 16), [s * 0.26, 1.12, 0]);
}
const glb = await new NodeIO().writeBinary(doc);
writeFileSync(join(out, 'mannequin.glb'), glb);

// ---------- textured "phone scan" GLB: one baked color texture, no PBR maps ----------
{
  const tb = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  const tp = await tb.newPage({ viewport: { width: 512, height: 512 } });
  await tp.setContent(`<canvas id=c width=512 height=512></canvas><script>
    const c=document.getElementById('c').getContext('2d');
    const g=c.createLinearGradient(0,0,512,0); g.addColorStop(0,'#1d2a48'); g.addColorStop(.5,'#34477a'); g.addColorStop(1,'#1d2a48');
    c.fillStyle=g; c.fillRect(0,0,512,512);
    for(let i=0;i<4000;i++){c.fillStyle='rgba(255,255,255,'+(Math.random()*0.06)+')';c.fillRect(Math.random()*512,Math.random()*512,2,2);}
    for(let y=0;y<512;y+=16){c.fillStyle='rgba(0,0,0,0.12)';c.fillRect(0,y,512,3);}
    const s=c.createLinearGradient(0,0,0,512); s.addColorStop(0,'rgba(255,240,220,0.25)'); s.addColorStop(1,'rgba(0,0,0,0.25)');
    c.fillStyle=s; c.fillRect(0,0,512,512);
  </script><style>body{margin:0}</style>`);
  const png = await tp.locator('#c').screenshot({ type: 'png' });
  await tb.close();

  const tdoc = new Document();
  const tbuf = tdoc.createBuffer();
  const tscene = tdoc.createScene('scene');
  const tex = tdoc.createTexture('baked').setImage(new Uint8Array(png)).setMimeType('image/png');
  const tmat = tdoc.createMaterial('scan').setBaseColorTexture(tex).setRoughnessFactor(1).setMetallicFactor(0);
  const add = (name, geometry, position) => {
    geometry.translate(...position);
    const pos = tdoc.createAccessor().setType('VEC3').setArray(new Float32Array(geometry.attributes.position.array)).setBuffer(tbuf);
    const nor = tdoc.createAccessor().setType('VEC3').setArray(new Float32Array(geometry.attributes.normal.array)).setBuffer(tbuf);
    const uv = tdoc.createAccessor().setType('VEC2').setArray(new Float32Array(geometry.attributes.uv.array)).setBuffer(tbuf);
    const prim = tdoc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setAttribute('TEXCOORD_0', uv).setMaterial(tmat);
    prim.setIndices(tdoc.createAccessor().setType('SCALAR').setArray(new Uint32Array(geometry.index.array)).setBuffer(tbuf));
    tscene.addChild(tdoc.createNode(name).setMesh(tdoc.createMesh(name).addPrimitive(prim)));
  };
  add('torso', new THREE.CapsuleGeometry(0.17, 0.45, 8, 24), [0, 1.15, 0]);
  add('head', new THREE.SphereGeometry(0.11, 24, 16), [0, 1.66, 0]);
  for (const s of [-1, 1]) {
    add(`leg${s}`, new THREE.CapsuleGeometry(0.065, 0.75, 6, 16), [s * 0.09, 0.45, 0]);
    add(`arm${s}`, new THREE.CapsuleGeometry(0.045, 0.55, 6, 16), [s * 0.26, 1.12, 0]);
  }
  const tglb = await new NodeIO().writeBinary(tdoc);
  writeFileSync(join(out, 'scan-textured.glb'), tglb);
  console.log('wrote scan-textured.glb', tglb.byteLength, 'bytes');
}
writeFileSync(join(out, 'not-a-model.txt'), 'hello, I am not a 3D file');
console.log('wrote mannequin.glb', glb.byteLength, 'bytes');

// ---------- USDZ (via three's exporter) ----------
{
  const { USDZExporter } = await import('three/addons/exporters/USDZExporter.js');
  const scene3 = new THREE.Scene();
  const mat = new THREE.MeshStandardMaterial({ color: 0xb9bfc8, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 1.1, 8, 24), mat);
  body.position.y = 0.85;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), mat);
  head.position.y = 1.62;
  scene3.add(body, head);
  const usdz = await new USDZExporter().parseAsync(scene3);
  writeFileSync(join(out, 'figure.usdz'), Buffer.from(usdz));
  console.log('wrote figure.usdz', usdz.byteLength, 'bytes');
}

// ---------- Gaussian splat PLY (standard 3DGS layout, SH degree 0) ----------
{
  const n = 6000;
  const props = ['x', 'y', 'z', 'nx', 'ny', 'nz', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3'];
  const header = `ply\nformat binary_little_endian 1.0\nelement vertex ${n}\n${props.map((p) => `property float ${p}`).join('\n')}\nend_header\n`;
  const body = new Float32Array(n * props.length);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    // A standing figure: points on a cylinder-ish body 1.7 m tall, head sphere on top.
    const onHead = i < n * 0.15;
    const a = rnd() * Math.PI * 2;
    const y = onHead ? 1.55 + rnd() * 0.22 : rnd() * 1.5;
    const r = onHead ? 0.1 : 0.12 + 0.06 * Math.sin((y / 1.5) * Math.PI);
    const o = i * props.length;
    body.set([Math.cos(a) * r, y, Math.sin(a) * r * 0.7, 0, 0, 0, 0.6, 0.2, -0.4, 3.0, -4.2, -4.2, -4.2, 1, 0, 0, 0], o);
  }
  writeFileSync(join(out, 'figure-splat.ply'), Buffer.concat([Buffer.from(header, 'ascii'), Buffer.from(body.buffer)]));
  console.log('wrote figure-splat.ply');
}
