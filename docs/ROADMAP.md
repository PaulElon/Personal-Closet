# Roadmap

Ordered by value. Each phase lists scope boundaries and the test that proves it's done.
Every item must stay free, open source and account-free (DECISIONS 008).

## v1.1 Nearby sync between iPhone, iPad and both people (no accounts, no servers)
- **Design:** device-to-device over WebRTC with QR-code signaling. Settings › Sync on device A shows a QR code (compressed SDP offer); device B scans it with the camera and shows its answer QR; A scans that. A data channel then exchanges changed records since the last sync cursor plus missing blobs, merged with the existing last-write-wins rules from `backup.ts` (extract a shared `mergeRecords()`). Works on the same Wi-Fi with host candidates only; no STUN/TURN server needed at home.
- Libraries (free): `qrcode` (MIT) to draw codes, `jsqr` (Apache-2.0) to read them from the camera (Safari has no `BarcodeDetector`).
- Fallback that works today: Settings › Back up, AirDrop the ZIP, Restore › Merge on the other device.
- **Done when:** two browser contexts edit the same closet offline, pair by exchanging codes (E2E injects the scanned text), and converge both ways including photos.

## v1.2 Free AI try-on ("see it on me"), running on the owner's PC
- Open-weights virtual try-on models are free for personal use (CC BY-NC-SA 4.0): **CatVTON** (runs in under 8 GB of GPU memory, ships a ComfyUI workflow), IDM-VTON, OOTDiffusion. Needs a Windows PC with an NVIDIA GPU (check before starting). **ComfyUI** (GPL-3.0) runs it locally.
- App side: Settings › Try-on: server address (default `http://127.0.0.1:8188`). When the app is opened in Chrome on that PC, it calls ComfyUI's HTTP API directly (localhost is allowed from an HTTPS page; start ComfyUI with `--enable-cors-header`). From iPhone/iPad, "Export try-on kit" saves the person's front render + garment cut-outs as files; "Add try-on photo" imports the result into the outfit. (Browsers block an HTTPS page from calling a plain-HTTP LAN address, so phones can't reach the PC directly without extra setup.)
- Chain top → bottom → outerwear; cache results per outfit; show them in the lookbook.
- **Done when:** a saved outfit shows a generated photo of the person wearing it, produced locally with no paid service.

## v1.3 Planning and packing
- Month calendar; packing lists from planned days; "not worn in 90 days" view; cost-per-wear.

## v1.4 Polish
- Manual cut-out touch-up brush (erase/restore) for background removal.
- In-browser model optimizer (texture downscale + meshopt via glTF-Transform) for scans > 50 MB.
- Drag-to-arrange flat-lay layouts per outfit.
- Self-host the background-removal model on GitHub Pages so nothing depends on IMG.LY's CDN.

## Later / optional
- Native wrapper (Capacitor) if ever needed. App Store distribution costs $99/yr, so it would need the owner's explicit go-ahead.
- Item import from product URLs or receipts.
