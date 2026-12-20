// Renders the app icons (PNG) from vector art using headless Chrome via Playwright.
// Usage: node scripts/make-icons.mjs   (re-run only when the icon design changes; PNGs are committed)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const out = join(dirname(fileURLToPath(import.meta.url)), '../public/icons');
mkdirSync(out, { recursive: true });

// Full-bleed square art (iOS and Android apply their own corner masks).
const art = (scale) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#18223a"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -262)">
    <path d="M156 420V214a100 100 0 0 1 200 0v206Z" fill="#eef0f2"/>
    <path d="M156 420V214a100 100 0 0 1 200 0v206" fill="none" stroke="#c39a45" stroke-width="14"/>
    <path d="M128 420h256" stroke="#c39a45" stroke-width="14" stroke-linecap="round"/>
    <path d="M206 190c10-22 28-34 50-36" fill="none" stroke="#dfe4ea" stroke-width="10" stroke-linecap="round"/>
    <path d="M256 268a14 14 0 1 1 14-14c0 9-14 10-14 20v4" fill="none" stroke="#18223a" stroke-width="9" stroke-linecap="round"/>
    <path d="M256 282 204 322a7 7 0 0 0 4 12h96a7 7 0 0 0 4-12Z" fill="none" stroke="#18223a" stroke-width="9" stroke-linejoin="round"/>
  </g>
</svg>`;

const targets = [
  { file: 'icon-192.png', size: 192, scale: 1 },
  { file: 'icon-512.png', size: 512, scale: 1 },
  { file: 'icon-maskable-512.png', size: 512, scale: 0.78 },
  { file: 'apple-touch-icon.png', size: 180, scale: 0.92 }
];

const executablePath = process.env.CHROME_PATH || undefined;
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<html><body style="margin:0;background:#18223a">${art(t.scale).replace('width="512" height="512"', `width="${t.size}" height="${t.size}"`)}</body></html>`
  );
  await page.screenshot({ path: join(out, t.file), clip: { x: 0, y: 0, width: t.size, height: t.size } });
  console.log('wrote', t.file);
}
await browser.close();
