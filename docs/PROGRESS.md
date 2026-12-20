# Progress

Single source of truth for status. Update in the same commit as any behavior change.

**Current version:** 0.1.0 (v1 feature-complete)
**Last verified:** 2026-12-20: lint 0 warnings, typecheck 0 errors, unit 48/48, E2E 34/34 passed on iPhone 15 Pro + iPad Pro 11 + desktop viewports (local run on Chrome; WebKit runs in CI), 5 skipped by design (network-only background-removal test; desktop-only offline test).

## Status

| Area | Status | Proof |
| --- | --- | --- |
| Onboarding (1–2 people, restore from backup) | Done | `closet.spec` onboarding, `backup.spec` |
| Closet: batch photo add, camera, paste cut-out, no-photo items | Done | `closet.spec` batch add |
| 69 categories, colors (auto), seasons, occasions, brand/size/material/notes | Done | `taxonomy.test`, `colors.test` |
| Favorites, laundry flag, search, filters, sort | Done | `closet.spec` |
| On-device background removal with undo | Done, needs network on first use | `bg.spec` (CI only) |
| 3D: GLB/glTF, USDZ/USD, OBJ, PLY mesh, Gaussian splats (PLY/SPZ/SPLAT/KSPLAT/SOG) | Done (GLB, USDZ, splat PLY covered by tests) | `model.spec` |
| 3D viewer controls, poster capture, AR Quick Look (USDZ, iOS) | Done | `model.spec` (poster coverage) |
| Built-in mannequin | Done | `tour.spec` |
| Dress: swipe rails, tap select, shuffle + locks + season filter, dress/top/bottom rule | Done | `dress.spec`, `outfit.test` |
| 3D / flat-lay preview, save/edit/duplicate/delete outfits, occasions, favorites | Done | `dress.spec` |
| Swipe deck (lookbook), wear today, plan a day, Today + week | Done | `dress.spec` |
| Backup ZIP export, import merge/replace, people matched by name | Done | `backup.test`, `backup.spec` |
| PWA: manifest, icons, offline, update prompt, persistent storage | Done | `pwa.spec` |
| iPhone / iPad / desktop layouts, light + dark | Done | `tour.spec` screenshots |
| CI (lint, typecheck, unit, build, E2E WebKit + Chromium) + GitHub Pages deploy | Workflow written | `.github/workflows/ci.yml` |

## Needs the owner

1. **GitHub Pages hosting.** Repo is private. Pages on a private repo needs GitHub Pro; otherwise make the repo public (it contains no personal data; everything personal stays on devices). Then Settings › Pages › Source: GitHub Actions.
2. **Install on each device** from Safari (Share › Add to Home Screen), then use a backup to copy the closet from one device to the other.
3. **3D scans** of both people (see in-app guide, People › How to get a realistic 3D scan).

## Known limitations

- Each device has its own data until cloud sync (ROADMAP v1.1). Backups + merge cover it meanwhile.
- First background removal downloads about 40 MB (model + runtime) from IMG.LY's CDN; offline afterwards.
- Very large scans (> 150 MB or many 4K textures) may exhaust iPhone memory; shrink with `gltf-transform optimize` (guide in app).
- Clothes are shown beside the 3D body (flat lay), not draped on it (ROADMAP v1.2 AI try-on).

## Next up

1. Verify CI is green on WebKit after first push; fix any Safari-only differences.
2. ROADMAP v1.1 cloud sync.

## Changelog

- 2026-12-20: v1 built: data layer, closet, batch add, background removal, 3D viewer (meshes + splats), outfit builder, swipe deck, Today/planning, backup/merge, PWA, docs, CI. Fixed during QA: rails could select a card mid-animation (now only user scrolls select); splat posters captured before sorting finished (now waits for pixels).
