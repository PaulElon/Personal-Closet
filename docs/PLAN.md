# Plan: research, decisions, scope, success criteria

Written 2026-12-20, before implementation. Status of each item lives in [PROGRESS.md](PROGRESS.md).

## The request (condensed)

An app for iPhone and iPad where Paul and his wife can: add every wearable item (by photo or by name/description); upload a high-quality, realistic 3D model of each of them; pick and save outfits, mark favorites; quickly swipe on phone or iPad to decide what to wear that day. Weather explicitly dropped. Save to a new GitHub repo "Personal Closet", documented so any agent can continue.

## Research findings

| Question | Finding | Consequence |
| --- | --- | --- |
| Native iOS app without a Mac? | Owner's computer is Windows. Native builds need Xcode (macOS). Sideloading with a free Apple ID (AltStore/Sideloadly) expires every **7 days** and allows 3 apps; $99/yr developer account removes this. [Engadget](https://engadget.com/2315074/how-to-sideload-apps-ios-even-in-united-states/), [Sideloadly FAQ](https://nutaku.freshdesk.com/support/solutions/articles/43000777012-sideloadly) | Native = weekly reinstall or $99/yr + a Mac/CI. |
| Installable web app on iOS | iOS 26 opens every Home Screen site as a web app by default; standalone apps have their own storage and are not subject to Safari's 7-day script-storage cap; WebKit origin quota ≈ 60% of disk (iOS 17+). [WebKit storage policy](https://webkit.org/?p=14403), [MDN quotas](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [iOS 26 web apps](https://www.idownloadblog.com/?p=1042326) | **PWA chosen.** Request persistent storage; provide backups. |
| GPU on iPhone web | WebGPU on by default in Safari 26 (iOS/iPadOS 26); WebGL2 everywhere. [web.dev](https://web.dev/blog/webgpu-supported-major-browsers?hl=pl), [gpuweb status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) | three.js (WebGL2) for 3D; WebGPU accelerates on-device background removal. |
| Realistic 3D people | Scaniverse (free, on-device; GLB/USDZ/OBJ/PLY), KIRI Engine (free tier; GLB/glTF/USDZ/PLY, 3DGS), Polycam (paid exports), in3D (selfie-video → rigged GLB/USDZ). Gaussian splatting is now standard in these apps. Ready Player Me shut down 2026-01-31. [3Dmag 2026](https://www.3dmag.com/3d-scanners/best-3d-scanning-apps/), [KIRI](https://apps.apple.com/us/app/kiri-engine-3d-scan-edit/id1577127142), [in3D](https://apple.co/2V9RvsS), [RPM shutdown](https://avatarsdk.com/ready-player-me-alternative/) | Support GLB/glTF, USDZ, OBJ, PLY and splats. In-app scanning guide. |
| Loading those formats in the browser | three.js r187 `USDLoader` reads USDA **and** USDC/USDZ; Spark (World Labs, MIT) renders PLY/SPZ/SPLAT/KSPLAT/SOG splats in three.js/WebGL2 incl. iOS. three's own `GaussianSplat` needs WebGPURenderer. [three USDLoader](https://threejs.org/docs/pages/USDLoader.html), [Spark](https://github.com/sparkjsdev/spark), [Spark 2.0](https://www.worldlabs.ai/blog/spark-2.0?hl=en-US) | Custom three.js viewer (not `<model-viewer>`, which is glTF-only). |
| Large models on iPhone | Quick Look/Safari limits are about decoded memory (4K textures ≈ 130 MB each), not file size; ~50 MB GLB is a practical runtime ceiling. [Apple forums](https://developer.apple.com/forums/thread/118710), [Needle](https://forum.needle.tools/t/file-size-limit-in-ios-quicklook/2115) | Warn above 150 MB; document `gltf-transform optimize`; render on demand; dispose GPU memory. |
| Clean item photos | Top wardrobe apps (Whering, Acloset, Indyx) all auto-remove backgrounds; users want manual undo. Whering's "Clueless"-style shuffle is a signature feature. [Indyx comparison](https://www.myindyx.com/versus/acloset-vs-whering), [Whering reviews](https://apps.apple.com/JP/app/id1519461680) | On-device background removal (IMG.LY ISNet, ~40 MB model, AGPL) with per-item undo; also accept iOS "Copy Subject" paste. Shuffle with locks. |
| Photoreal try-on | Diffusion try-on APIs (FASHN v1.6 ≈ $0.075/image on fal; Try-On Max) take a person image + garment image. [fal FASHN](https://fal.ai/models/fal-ai/fashn/tryon/v1.6/llms.txt), [FASHN API](https://docs.fashn.ai/api-reference/tryon-v1-6) | Not v1 (needs API key + per-image cost). Roadmap: use the 3D model's front render as the person image. |
| Hosting | GitHub Pages is free for public repos; private repos need GitHub Pro. [GitHub plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans) | Repo created private; Pages needs Pro or a public repo (owner's call). Code contains no personal data. |

## Architecture (v1)

Local-first PWA. IndexedDB (Dexie) holds records and image/3D blobs. No server. Every record is sync-ready (UUID, `updatedAt`, tombstones) so a cloud sync can be added without migrations. ZIP backups move data between devices with last-write-wins merge.

## Scope

**In v1:** onboarding (1–2 people; restore from backup); closet CRUD with batch photo add, camera, paste cut-out, no-photo items, 69 categories, colors, seasons, occasions, brand/size/material/notes, favorites, laundry, search/filter/sort; on-device background removal; 3D model upload (GLB/glTF/USDZ/USD/OBJ/PLY/splats) with viewer controls, poster capture, AR Quick Look; built-in mannequin; outfit builder with swipe rails, shuffle + locks + season filter, dress/top/bottom rules, 3D/flat-lay preview; save/edit/duplicate/delete outfits, favorites, occasions; full-screen swipe deck; wear today / plan a day; Today + week view; backup/restore/merge; storage persistence; offline; iPhone + iPad + desktop layouts; light/dark.

**Not in v1 (explicit):** weather; cloud sync; AI try-on; garment draping/cloth sim on 3D bodies; App Store/native wrapper; social/sharing; shopping.

## Testable success criteria

1. `npm run lint` 0 warnings, `npm run typecheck` 0 errors, all unit tests pass.
2. E2E passes on iPhone 15 Pro, iPad Pro 11 (landscape) and desktop viewports with **zero console errors**: onboarding + persistence; batch add of 3 photos with category/name review; edit/favorite/delete; no-photo item; search; rail tap + swipe selection; shuffle always yields a wearable outfit; dress clears top/bottom; locks hold; save → outfits grid → swipe deck → wear today → Today shows it; GLB upload renders (poster coverage > 2%) and persists; invalid file explained; backup → erase → restore (36 items, 4 outfits) → re-import merges with 0 added.
3. PWA: manifest valid (standalone, 192/512/maskable icons, apple-touch-icon), opens offline after first visit.
4. Background removal produces a transparent cut-out on a real photo (CI, network required).
5. Repo contains AGENTS.md, CLAUDE.md, PROGRESS.md, ROADMAP.md, DECISIONS.md; CI runs all of the above on WebKit + Chromium.
