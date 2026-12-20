# Decisions (ADR log)

Newest last. Each entry: context → decision → consequences. Add an entry when you make a choice another agent might otherwise undo.

### 001 Installable web app (PWA), not a native iOS app — 2026-12-20
Owner uses Windows; native needs macOS/Xcode and either weekly re-signing (free Apple ID) or $99/yr. iOS 26 runs Home Screen sites as standalone web apps with their own durable storage.
→ PWA (Vite + React + TS). Consequences: one codebase for iPhone/iPad/desktop; fully testable in CI on WebKit; no App Store. A native wrapper (Capacitor) stays possible later without rewriting.

### 002 Local-first storage in IndexedDB; sync-ready records — 2026-12-20
No backend wanted for v1 (privacy, cost, zero setup).
→ Dexie tables for people/items/outfits/wear/blobs/settings. Every record has UUID, `updatedAt`, soft-delete tombstone. Blobs immutable. Consequences: per-device data; backups/merge bridge devices; adding cloud sync later needs no migration.

### 003 ZIP backups with last-write-wins merge; people matched by name — 2026-12-20
Two devices that each ran onboarding would otherwise end up with two "Paul" records.
→ Import merges per record by `updatedAt`; incoming people whose name matches a local person are re-pointed to the local id. A newer person record without a model never erases a model the device has; an older record may still supply a missing model. Export streams blobs (STORE) so big 3D files never sit in memory.

### 004 Custom three.js viewer instead of `<model-viewer>` — 2026-12-20
`<model-viewer>` is glTF-only. Scans arrive as GLB, USDZ, PLY and Gaussian splats.
→ `src/three/engine.ts`: GLTF (Draco/KTX2/Meshopt), USDLoader (USDA+USDC), OBJ, PLY meshes, Spark for splats; render-on-demand; transparent canvas; PNG poster via snapshot. Decoders are vendored to `public/decoders` by `scripts/copy-decoders.mjs` for offline use.

### 005 Background removal on-device with IMG.LY (AGPL-3.0) — 2026-12-20
Clean cut-outs are what make wardrobe apps look good; sending photos to a server is undesirable.
→ `@imgly/background-removal` loaded lazily; model fetched from IMG.LY's CDN on first use and cached by the service worker; per-item undo. **License:** AGPL-3.0. Fine for this private, personal app. If the app is ever distributed to others, either publish the source under AGPL or swap in a differently licensed model (the integration is isolated in `src/lib/bgremove.ts`).

### 006 Hash router, no router library — 2026-12-20
Works from any sub-path (GitHub Pages) and in standalone mode without server rewrites; ~60 lines.

### 007 Garments shown as flat-lay next to the 3D body, not draped on it — 2026-12-20
Draping photographed clothes on a scanned body needs 3D garment assets or a diffusion try-on service. Neither is achievable on-device from phone photos today.
→ v1 shows the person's 3D model in the mirror with the outfit's flat-lay beside it. AI try-on is on the roadmap.
