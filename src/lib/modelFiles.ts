import type { ModelFormat } from './types';

// Identifies 3D files by extension *and* content so a renamed or mislabeled export still opens,
// and so we can explain problems (e.g. a .gltf that points at separate texture files) up front.

export const MODEL_EXTENSIONS = ['glb', 'gltf', 'usdz', 'usdc', 'usda', 'usd', 'obj', 'ply', 'spz', 'splat', 'ksplat', 'sog'] as const;

export const SPLAT_FORMATS: readonly ModelFormat[] = ['ply-splat', 'spz', 'splat', 'ksplat', 'sog'];

export const LARGE_MODEL_BYTES = 150 * 1024 * 1024;

export class ModelFileError extends Error {}

function ext(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim());
  return (m?.[1] ?? '').toLowerCase();
}

function ascii(bytes: Uint8Array, start: number, len: number): string {
  let s = '';
  for (let i = start; i < Math.min(bytes.length, start + len); i++) s += String.fromCharCode(bytes[i] ?? 0);
  return s;
}

export function isSplat(format: ModelFormat): boolean {
  return SPLAT_FORMATS.includes(format);
}

/**
 * @param head the first few KB of the file (4 KB is plenty; PLY headers are small).
 */
export function detectModelFormat(fileName: string, head: Uint8Array): ModelFormat {
  const e = ext(fileName);
  const magic4 = ascii(head, 0, 4);

  if (magic4 === 'glTF') return 'glb';
  if (ascii(head, 0, 8) === 'PXR-USDC' || ascii(head, 0, 5) === '#usda') return 'usd';
  if (magic4 === 'ply\n' || magic4 === 'ply\r') {
    const header = ascii(head, 0, Math.min(head.length, 8192));
    return /property\s+\S+\s+(f_dc_0|scale_0|rot_0)\b/.test(header) || /element\s+chunk/.test(header) ? 'ply-splat' : 'ply-mesh';
  }
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  const isGzip = head[0] === 0x1f && head[1] === 0x8b;

  switch (e) {
    case 'glb':
      throw new ModelFileError('This .glb file looks damaged — it is missing the glTF header. Try exporting it again.');
    case 'gltf': {
      const text = ascii(head, 0, head.length).trimStart();
      if (!text.startsWith('{')) throw new ModelFileError('This .gltf file is not valid JSON. Export as .glb instead.');
      return 'gltf';
    }
    case 'usdz':
      if (!isZip) throw new ModelFileError('This .usdz file looks damaged. Try exporting it again.');
      return 'usdz';
    case 'usdc':
    case 'usda':
    case 'usd':
      return 'usd';
    case 'obj':
      return 'obj';
    case 'spz':
      if (!isGzip) throw new ModelFileError('This .spz file looks damaged. Try exporting it again.');
      return 'spz';
    case 'splat':
      return 'splat';
    case 'ksplat':
      return 'ksplat';
    case 'sog':
      return 'sog';
    case 'ply':
      throw new ModelFileError('This .ply file is missing its header. Try exporting it again.');
    default:
      if (isZip) return 'usdz';
      throw new ModelFileError(
        `“${fileName}” isn’t a 3D file this app can open. Use GLB (best), USDZ, glTF, OBJ, or a Gaussian splat (PLY, SPZ, SPLAT, KSPLAT, SOG).`
      );
  }
}

/** A .gltf must embed its buffers/images (data: URIs); separate .bin/.png files can't be uploaded alongside it. */
export function gltfExternalRefs(json: unknown): string[] {
  const refs: string[] = [];
  if (!json || typeof json !== 'object') return refs;
  const j = json as { buffers?: { uri?: string }[]; images?: { uri?: string }[] };
  for (const b of j.buffers ?? []) if (b.uri && !b.uri.startsWith('data:')) refs.push(b.uri);
  for (const i of j.images ?? []) if (i.uri && !i.uri.startsWith('data:')) refs.push(i.uri);
  return refs;
}

export async function readHead(file: Blob, bytes = 8192): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, bytes).arrayBuffer());
}

export function formatLabel(f: ModelFormat): string {
  const labels: Record<ModelFormat, string> = {
    glb: 'GLB mesh',
    gltf: 'glTF mesh',
    usdz: 'USDZ mesh',
    usd: 'USD mesh',
    obj: 'OBJ mesh',
    'ply-mesh': 'PLY mesh',
    'ply-splat': 'Gaussian splat (PLY)',
    spz: 'Gaussian splat (SPZ)',
    splat: 'Gaussian splat',
    ksplat: 'Gaussian splat (KSPLAT)',
    sog: 'Gaussian splat (SOG)'
  };
  return labels[f];
}
