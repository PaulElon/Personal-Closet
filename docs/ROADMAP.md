# Roadmap

Ordered by value. Each phase lists scope boundaries and the test that proves it's done.

## v1.1 Cloud sync between iPhone, iPad and both people
- **Design:** Cloudflare Worker + D1 (records) + R2 (blobs). Household secret (bearer token) entered once per device. Protocol: `POST /sync {since, changes[]}` → server upserts LWW by `updatedAt`, returns changes after `since` + new cursor. Blobs content-addressed `PUT /blob/:id` / `GET /blob/:id`, uploaded lazily.
- Client: `src/lib/sync.ts` reusing the merge rules from `backup.ts` (extract shared `mergeRecords()`), background sync on app open and after writes, offline queue.
- **Done when:** two browser contexts edit the same closet offline, reconnect, and converge (E2E with a local Worker via `wrangler dev`).
- Needs from owner: a Cloudflare account (free tier covers this).

## v1.2 AI try-on ("see it on me")
- Render the person's 3D model front view (already captured as the poster) → send with garment images to a try-on API (FASHN Try-On Max / v1.6 or similar) using the owner's API key stored on-device.
- Chain top → bottom → outerwear; cache results per outfit.
- **Done when:** a saved outfit shows a generated photo of the person wearing it; cost per image shown before generating.

## v1.3 Planning and packing
- Month calendar; packing lists from planned days; "not worn in 90 days" view; cost-per-wear.

## v1.4 Polish
- Manual cut-out touch-up brush (erase/restore) for background removal.
- In-browser model optimizer (texture downscale + meshopt via glTF-Transform) for scans > 50 MB.
- Drag-to-arrange flat-lay layouts per outfit.

## Later / optional
- Native wrapper (Capacitor) for App Store/TestFlight if ever needed.
- Item import from product URLs or receipts.
