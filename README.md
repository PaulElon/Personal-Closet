# Personal Closet

An installable iPhone + iPad app for two people's wardrobes: photograph every piece you own, keep a 3D model of each person, build outfits by swiping brass "rails" of clothes, save favorites, and swipe through saved looks each morning to pick what to wear.

<p>
  <img src="docs/screenshots/iphone-closet.jpg" width="200" alt="Closet grid">
  <img src="docs/screenshots/iphone-dress.jpg" width="200" alt="Dress screen with 3D mirror and rails">
  <img src="docs/screenshots/iphone-swipe.jpg" width="200" alt="Swipe deck of outfits">
</p>
<img src="docs/screenshots/ipad-dress.jpg" width="620" alt="iPad layout">

## Install on iPhone and iPad (no App Store, no Mac)

1. Open the app's web address in **Safari** (GitHub Pages: `https://paulelon.github.io/Personal-Closet/` once Pages is enabled; see [docs/PROGRESS.md](docs/PROGRESS.md)).
2. Tap **Share**, then **Add to Home Screen**.
3. Open **Closet** from the Home Screen. It runs full screen and works offline.

Do this on each device. Each device keeps its own closet; use **People › Settings › Make a backup** and **Import a backup** (AirDrop/Files) to copy or merge between iPhone and iPad.

## What it does

| Area | What you can do |
| --- | --- |
| Closet | Add many photos at once, from the camera, or with no photo; 69 categories covering everything wearable; auto color detection and naming; on-device background removal; owner (each person or shared); seasons, occasions, brand, size, notes; favorites; laundry flag; search, filters, sort. |
| People | One 3D model per person: GLB/glTF, USDZ/USD, OBJ, PLY, and Gaussian splats (PLY, SPZ, SPLAT, KSPLAT, SOG). Orbit/zoom, upright/facing fixes, brightness, auto-turn, AR Quick Look for USDZ. A built-in mannequin until a scan is added. |
| Dress | Swipe a rail per slot (tops, layers, outerwear, dresses, bottoms, shoes, hats, glasses, ties & scarves, socks, belts, bags, jewelry, gloves). Shuffle with locks and an in-season filter. Dress-vs-top/bottom rules enforced. 3D view or flat lay. Save, favorite, "wear today". |
| Outfits | Grid of flat-lay collages, filters, favorites, plan for a date, history, duplicate, edit. Full-screen swipe deck (favorites first, least-recently-worn next). |
| Today | Today's outfit and the week ahead; tap a day to plan. |
| Data | Stored only on the device (IndexedDB). ZIP backups with merge (last-write-wins, people matched by name). |

Weather is intentionally out of scope (per the original request).

## Development

Requires Node 22+.

```bash
npm install
npm run dev          # http://localhost:5173
npm run verify       # lint + typecheck + unit + build + E2E (the definition of done)
```

| Command | Purpose |
| --- | --- |
| `npm run lint` / `npm run typecheck` | ESLint (zero warnings) / TypeScript strict |
| `npm test` | Vitest unit tests (domain logic, IndexedDB via fake-indexeddb, backup/zip) |
| `npm run build` | Production build + service worker |
| `npm run e2e` | Playwright against the production build (WebKit iPhone + iPad, Chromium desktop) |
| `PW_CHROME=1 npm run e2e` | Same, on locally installed Chrome when WebKit can't be downloaded |
| `node scripts/make-fixtures.mjs` / `node scripts/make-icons.mjs` | Regenerate E2E fixtures / app icons |

## For agents and contributors

Start with **[AGENTS.md](AGENTS.md)** (architecture, conventions, definition of done), then **[docs/PROGRESS.md](docs/PROGRESS.md)** (what's done, what's next). Research and decisions: [docs/PLAN.md](docs/PLAN.md), [docs/DECISIONS.md](docs/DECISIONS.md), [docs/ROADMAP.md](docs/ROADMAP.md).
