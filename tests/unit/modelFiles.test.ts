import { describe, expect, it } from 'vitest';
import { ModelFileError, detectModelFormat, gltfExternalRefs, isSplat } from '../../src/lib/modelFiles';

const bytes = (s: string) => new TextEncoder().encode(s);

describe('detectModelFormat', () => {
  it('recognises GLB by magic even with the wrong extension', () => {
    expect(detectModelFormat('scan.bin', bytes('glTF\u0002\u0000\u0000\u0000'))).toBe('glb');
  });

  it('distinguishes splat PLY from mesh PLY', () => {
    const splat = 'ply\nformat binary_little_endian 1.0\nelement vertex 10\nproperty float x\nproperty float f_dc_0\nproperty float scale_0\nend_header\n';
    const mesh = 'ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nend_header\n';
    expect(detectModelFormat('me.ply', bytes(splat))).toBe('ply-splat');
    expect(detectModelFormat('me.ply', bytes(mesh))).toBe('ply-mesh');
    expect(isSplat('ply-splat')).toBe(true);
    expect(isSplat('ply-mesh')).toBe(false);
  });

  it('accepts USDZ zips, USD crate files and splat formats', () => {
    expect(detectModelFormat('me.usdz', new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0]))).toBe('usdz');
    expect(detectModelFormat('me.usdc', bytes('PXR-USDC'))).toBe('usd');
    expect(detectModelFormat('me.spz', new Uint8Array([0x1f, 0x8b, 8, 0]))).toBe('spz');
    expect(detectModelFormat('me.splat', new Uint8Array([1, 2, 3]))).toBe('splat');
    expect(detectModelFormat('me.ksplat', new Uint8Array([1]))).toBe('ksplat');
    expect(detectModelFormat('me.sog', new Uint8Array([1]))).toBe('sog');
    expect(detectModelFormat('me.gltf', bytes('  {"asset":{"version":"2.0"}}'))).toBe('gltf');
  });

  it('explains unsupported or damaged files', () => {
    expect(() => detectModelFormat('photo.jpg', new Uint8Array([0xff, 0xd8]))).toThrow(ModelFileError);
    expect(() => detectModelFormat('me.glb', bytes('nope'))).toThrow(/damaged/);
    expect(() => detectModelFormat('me.usdz', bytes('nope'))).toThrow(/damaged/);
  });

  it('flags glTF files that reference external buffers or textures', () => {
    expect(gltfExternalRefs({ buffers: [{ uri: 'scene.bin' }], images: [{ uri: 'data:image/png;base64,AA' }, { uri: 'tex.png' }] })).toEqual([
      'scene.bin',
      'tex.png'
    ]);
    expect(gltfExternalRefs({ buffers: [{ uri: 'data:application/octet-stream;base64,AA' }] })).toEqual([]);
  });
});
