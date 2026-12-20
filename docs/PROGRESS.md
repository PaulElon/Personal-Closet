# Progress

Single source of truth for status. Update in the same commit as any behavior change.
**Session handoff (where work stopped and what to do next): [HANDOFF.md](HANDOFF.md).**

**Current version:** 0.2.0 on `main` (v1 + realism + photo quality + all critical/high review fixes).
**Last verified (main):** 2026-12-20: lint 0 warnings, typecheck 0 errors, unit 62/62, local E2E 87 passed / 12 skipped by design (Chrome; iPhone 15 Pro, iPad Pro 11, desktop). CI on real WebKit + Chromium (commit 2348111): 88 passed, 11 skipped, 0 failed, 0 flaky. Post-build offline check passes (precache 2.38 MB). The Pages deploy job fails only because Pages isn't enabled yet (owner step).

## Status

| Area | Status | Proof |
| --- | --- | --- |
| Onboarding (1–2 people, restore from backup) | Done | `closet.spec` onboarding, `backup.spec` |
| Closet: batch photo add, camera, paste cut-out, no-photo items | Done | `closet.spec` batch add |
| 69 categories, colors (auto), seasons, occasions, brand/size/material/notes | Done | `taxonomy.test`, `colors.test` |
| Favorites, laundry flag, search, filters, sort | Done | `closet.spec` |
| On-device background removal with undo; halo-free edges; WebP storage on Safari | Done, needs network on first use | `bg.spec` (CI only), `images.test`, `closet.spec` WebP test |
| 3D: GLB/glTF, USDZ/USD, OBJ, PLY mesh, Gaussian splats (PLY/SPZ/SPLAT/KSPLAT/SOG); cm/mm scans rescaled to meters | Done (GLB, USDZ, OBJ in cm, splat PLY covered by tests) | `model.spec` |
| 3D viewer controls, poster capture, AR Quick Look (USDZ, iOS) | Done | `model.spec` (poster coverage) |
| Contact shadows, "as scanned" lighting (auto for phone scans), max anisotropy, Retina density | Done | `model.spec` lighting test + stage screenshots |
| Built-in mannequin | Done | `tour.spec` |
| Dress: swipe rails, tap select, shuffle + locks + season filter, dress/top/bottom rule | Done | `dress.spec`, `outfit.test` |
| 3D / flat-lay preview, save/edit/duplicate/delete outfits, occasions, favorites | Done | `dress.spec` |
| Swipe deck (lookbook), wear today, plan a day, Today + week | Done | `dress.spec` |
| Backup ZIP export, import merge/replace, people matched by name | Done | `backup.test`, `backup.spec` |
| PWA: manifest, icons, offline (incl. first launch after install/update), update checks on resume + hourly, sticky update prompt, Settings › Check for updates, persistent storage | Done | `pwa.spec`, `scripts/check-build.mjs` |
| iPhone / iPad / desktop layouts, light + dark | Done | `tour.spec` screenshots |
| CI (lint, typecheck, unit, build, E2E WebKit + Chromium) + GitHub Pages deploy | Running | `.github/workflows/ci.yml` |

## Needs the owner

1. GitHub › repo Settings › Pages › Source: **GitHub Actions** (agents can't change this setting).
2. Install on each device from Safari (Share › Add to Home Screen), then use a backup to copy the closet between devices.
3. 3D scans of both people (free route in HANDOFF.md, item 3).

## Known limitations

- Each device has its own data until cloud sync (ROADMAP v1.1). Backups + merge cover it meanwhile.
- First background removal downloads about 40 MB from IMG.LY's free CDN; offline afterwards.
- Very large scans (> 150 MB or many 4K textures) may exhaust iPhone memory; shrink with `gltf-transform optimize`.
- Clothes are shown beside the 3D body (flat lay), not draped on it. Free local AI try-on is planned (HANDOFF.md item 4).

## Changelog

- 2026-12-20 (session 2, cont.): Phone landscape layout (side-by-side Dress, compact title and icon-only tab bar on short screens); opaque tab bar; dark-mode review of main screens.
- 2026-12-20 (session 2, cont.): M6 reopening a 3D view reuses the parsed scan; M13 photos decoded once; L8 rail keyboard navigation; iOS launch screens for all current iPhones/iPads; posters captured by reading pixels right after rendering (WebKit gave blank posters with toBlob on WebGL), resizes held during capture.
- 2026-12-20 (session 2, cont.): M3 scroll kept on Back; M10 update checks + sticky update prompt + Check for updates; M11 sticky outfit preview while swiping rails on iPhone; M16 cm/mm scans rescaled; L1, L2, L4, L6, L7, L9, L10, L13, L14, L15. Solid disabled buttons; tab/action bars nearly opaque.
- 2026-12-20 (session 2, cont.): Review fixes H1 (backup prepared, then shared from its own tap), M1 shuffle, M2 double wear log, M4 one color per pick, M5 brightness slider (live view, debounced save, no camera reset), M7 queued snapshots, M8 GC grace period (DB v2 index), M12 lazy images, M15 device-only settings, M17 confirm sheets, L5, L11 (900x1200 WebP posters). CI's WebKit run went green after the Blob-storage fallback.
- 2026-12-20 (session 2, cont.): Fixed all 4 critical and 5 of 6 high review findings (docs/review/2026-12-20-review.md): C1 late cut-out overwrote the next item; C2 blank app / stuck 3D offline on first launch (chunking) + post-build precache check; C3 sheet lost focus per keystroke; C4 Replace import wiped data before it could fail (now CRC-verified, one transaction); H2 iOS zoom on small form controls; H3 dark-mode contrast; H4 GPU context-loss loop; H5 Today stuck on yesterday; H6 focus trap + title focus. Also: files are stored as raw bytes where IndexedDB refuses Blobs (Safari Private Browsing, WebKit test browsers), the cause of the 10 WebKit-only CI failures.
- 2026-12-20 (session 2, cont.): Photos stored at 2048 px (thumbs 720); transparent cut-outs encoded as WebP on Safari via WebAssembly libwebp; cut-out edge halo removal. Free-only 3D guide. Independent code review saved to docs/review/ (4 critical, 6 high findings being fixed next).
- 2026-12-20 (session 2, cont.): Realism merged. Soft baked contact shadows (drawn under splats, not over them); "As scanned" unlit display for phone scans with a Studio light option; max anisotropic filtering; up to 3x pixel density. Splat posters wait until sorting settles (fixed 0.7% blank posters on iPhone). Person screen: stage fits between title and tab bar so feet and floor are visible; visible "Lighting" label; brightness slider also refreshes the poster from the keyboard.
- 2026-12-20 (session 2): Repo created and pushed (public, free Pages). Started realism branch: contact shadows, as-scanned lighting, anisotropy, Retina density, textured scan fixture. Wrote HANDOFF.md. Owner requirement recorded: 100% free and open source, no sign-ups.
- 2026-12-20: v1 built: data layer, closet, batch add, background removal, 3D viewer (meshes + splats), outfit builder, swipe deck, Today/planning, backup/merge, PWA, docs, CI. Fixed during QA: rails could select a card mid-animation (now only user scrolls select); splat posters captured before sorting finished (now waits for pixels).
