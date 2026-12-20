/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// BASE_PATH lets GitHub Pages serve the app from /Personal-Closet/. Local dev/tests use "/".
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString())
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg'],
      manifest: {
        id: base,
        name: 'Personal Closet',
        short_name: 'Closet',
        description: 'Catalog your wardrobe, see yourselves in 3D, and swipe through outfits.',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#eef0f2',
        theme_color: '#eef0f2',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // App shell + regular chunks are precached so the app opens offline.
        // The 3D decoders in public/decoders are precached too, so compressed scans open offline.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}', 'decoders/**/*.wasm'],
        // Cached on first use instead (CacheFirst below): the Gaussian-splat renderer (~2.8 MB), the background-removal
        // library + ONNX runtime, all hashed WASM (ONNX, WebP encoder), three.js's own bundled copies of the Draco/Basis
        // decoders (unused: engine.ts points the loaders at public/decoders) and Draco's asm.js fallback.
        // scripts/check-build.mjs fails the build if anything the app shell or 3D engine imports statically is missing.
        globIgnores: [
          '**/spark.module-*.js',
          '**/ort*.js',
          '**/dist-*.js',
          '**/assets/*.wasm',
          '**/assets/draco_*',
          '**/assets/basis_*',
          '**/decoders/draco/draco_decoder.js',
          // iOS launch images: iOS stores them when the app is added to the Home Screen.
          '**/splash/**'
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\.(?:js|wasm|mjs)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'lazy-chunks', expiration: { maxEntries: 60 } }
          },
          {
            // Background-removal model + ONNX runtime files served by IMG.LY's CDN.
            urlPattern: ({ url }) => url.hostname === 'staticimgly.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'bg-removal-model',
              expiration: { maxEntries: 40 },
              cacheableResponse: { statuses: [0, 200] }
            }
          }
        ]
      }
    })
  ],
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 3000,
    // No manualChunks: forcing modules into named chunks moved shared code (Vite's preload helper,
    // three.js core) into the lazy background-removal / Spark chunks, which the app shell then imported
    // statically, so the app failed to start offline (review C2). Natural splitting keeps lazy code lazy;
    // tests/unit/build.test.ts checks that everything the shell and the 3D engine import is precached.
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts'],
    restoreMocks: true
  }
});
