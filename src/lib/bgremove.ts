// On-device background removal (IMG.LY, ISNet via ONNX Runtime Web). Loaded lazily: the JS chunk,
// WASM runtime and model (~40 MB for the quantized model) only download the first time it's used,
// then the service worker keeps them for offline use. Photos never leave the device.
// License note: @imgly/background-removal is AGPL-3.0 — see docs/DECISIONS.md.

export type BgProgress = (phase: 'download' | 'process', fraction: number) => void;

export type BgModel = 'isnet_quint8' | 'isnet_fp16';

/** Overridable for tests / self-hosting (e.g. VITE_BG_PUBLIC_PATH=/bg-data/). Empty = IMG.LY CDN default. */
const PUBLIC_PATH = (import.meta.env.VITE_BG_PUBLIC_PATH as string | undefined) || undefined;

declare global {
  interface Window {
    /** E2E seam: tests install a fake remover (via addInitScript) to control timing without the 40 MB model. */
    __pcTestRemoveBackground?: (image: Blob) => Promise<Blob>;
  }
}

function hasWebGPU(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

export async function removeBackground(image: Blob, opts: { model?: BgModel; onProgress?: BgProgress } = {}): Promise<Blob> {
  const fake = typeof window !== 'undefined' ? window.__pcTestRemoveBackground : undefined;
  if (fake) {
    opts.onProgress?.('process', 0.5);
    const out = await fake(image);
    opts.onProgress?.('process', 1);
    return out;
  }
  const lib = await import('@imgly/background-removal');
  let downloaded = false;
  const result = await lib.removeBackground(image, {
    ...(PUBLIC_PATH ? { publicPath: new URL(PUBLIC_PATH, window.location.href).href } : {}),
    model: opts.model ?? 'isnet_quint8',
    device: hasWebGPU() ? 'gpu' : 'cpu',
    output: { format: 'image/png' },
    progress: (key: string, current: number, total: number) => {
      if (!opts.onProgress || total <= 0) return;
      if (key.startsWith('fetch')) {
        opts.onProgress('download', current / total);
      } else if (!downloaded) {
        downloaded = true;
        opts.onProgress('process', 0.5);
      }
    }
  });
  opts.onProgress?.('process', 1);
  return result;
}
