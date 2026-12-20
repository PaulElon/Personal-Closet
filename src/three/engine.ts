import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { LightingMode, ModelFormat, ViewerPrefs } from '../lib/types';
import { ContactShadow } from './contactShadow';
import { createMannequin } from './mannequin';

// One reusable WebGL viewer for people: meshes (GLB/glTF/USDZ/OBJ/PLY) and Gaussian splats (via Spark).
// - Renders on demand (no idle render loop → battery friendly on iPhone).
// - Transparent canvas so the surrounding "mirror" styling shows through; posters come out as PNGs with alpha.
// - Disposes GPU memory aggressively: iOS Safari only allows a few live WebGL contexts.

export type ModelSource =
  | { kind: 'mannequin' }
  /** cacheKey (the stored blob id) lets a re-opened stage reuse the parsed scan instead of parsing it again. */
  | { kind: 'file'; blob: Blob; format: ModelFormat; fileName: string; cacheKey?: string };

/**
 * The most recently parsed mesh scan (review M6). Switching 3D ⇄ Flat lay or reopening a screen creates a new
 * viewer; without this, every mount re-read and re-parsed the file (seconds for a 100 MB scan). Viewers get a
 * clone that shares geometry, materials and textures; the shared data is freed only when another scan
 * replaces it here. Splats aren't cached (their GPU data belongs to one renderer). Very large files aren't
 * cached either, so a huge scan isn't kept in memory while nothing shows it.
 */
const MESH_CACHE_MAX_BYTES = 150 * 1024 * 1024;
let meshCache: { key: string; object: THREE.Object3D } | null = null;

function cacheMesh(key: string, object: THREE.Object3D): void {
  if (meshCache && meshCache.key !== key) disposeObject(meshCache.object);
  meshCache = { key, object };
}

export interface LoadInfo {
  kind: 'mesh' | 'splat';
  triangles: number;
  splats: number;
  heightMeters: number;
  /** Textured scans whose materials carry only a color map were lit by the real world: show them "as scanned". */
  suggestedLighting: LightingMode;
  /** Largest texture edge in pixels (0 when untextured). */
  maxTexture: number;
}

const TEXTURE_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'specularMap'] as const;

function materialsOf(root: THREE.Object3D): THREE.Material[] {
  const out: THREE.Material[] = [];
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m || !(o as THREE.Mesh).isMesh) return;
    out.push(...(Array.isArray(m) ? m : [m]));
  });
  return out;
}

/** Photogrammetry exports usually have a single baked color texture and no PBR maps. */
/**
 * Scans exported in centimeters or millimeters (common for OBJ and PLY) are ~175 or ~1750 units tall, which
 * puts the studio light inside the model and breaks the camera and shadow framing (review M16). A person is
 * at most a few meters, so anything much larger is rescaled to meters.
 */
export function normalizeUnits(object: THREE.Object3D): number {
  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  const scale = longest > 1000 ? 0.001 : longest > 20 ? 0.01 : 1;
  if (scale !== 1) {
    object.scale.multiplyScalar(scale);
    object.updateMatrixWorld(true);
  }
  return scale;
}

export function suggestLighting(root: THREE.Object3D): LightingMode {
  const mats = materialsOf(root) as (THREE.Material & Partial<Record<(typeof TEXTURE_KEYS)[number], THREE.Texture | null>>)[];
  const textured = mats.filter((m) => m.map);
  if (textured.length === 0) return 'studio';
  const pbr = textured.some((m) => m.normalMap || m.roughnessMap || m.metalnessMap);
  return pbr ? 'studio' : 'scan';
}

const BASE = import.meta.env.BASE_URL;

function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
    const disposable = o as unknown as { dispose?: () => void };
    if (o !== root && typeof disposable.dispose === 'function' && !(o as THREE.Mesh).isMesh) disposable.dispose();
  });
  const top = root as unknown as { dispose?: () => void };
  if (typeof top.dispose === 'function') top.dispose();
}

function countTriangles(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!g || !(o as THREE.Mesh).isMesh) return;
    n += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
  });
  return Math.round(n);
}

export class ModelViewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  readonly controls: OrbitControls;
  private container: HTMLElement;
  private pivot = new THREE.Group(); // receives yaw
  private holder = new THREE.Group(); // receives pitch fix
  private content: THREE.Object3D | null = null;
  private shadow = new ContactShadow();
  private keyLight: THREE.DirectionalLight;
  private originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private lighting: LightingMode = 'studio';
  private suggested: LightingMode = 'studio';
  private spark: (THREE.Object3D & { dispose?: () => void }) | null = null;
  private resizeObserver: ResizeObserver;
  private raf = 0;
  private disposed = false;
  private homeDistance = 4;
  private homeTarget = new THREE.Vector3(0, 0.9, 0);
  private loadToken = 0;
  private isSplatContent = false;
  /** Content is a clone of the shared mesh cache (don't dispose its geometry/materials/textures). */
  private contentShared = false;
  onContextLost?: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-label', '3D model. Drag to turn, pinch to zoom.');
    canvas.setAttribute('role', 'img');
    container.appendChild(canvas);
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 0.6));
    // Soft key light from the front-left, like a large softbox; the room environment provides fill.
    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.3);
    this.keyLight.position.set(-1.4, 3.0, 2.6);
    this.scene.add(this.keyLight);
    this.scene.add(this.shadow.group);

    this.pivot.add(this.holder);
    this.scene.add(this.pivot);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.addEventListener('change', this.requestRender);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLost?.();
  };

  requestRender = (): void => {
    if (this.disposed || this.raf) return;
    this.raf = requestAnimationFrame(this.frame);
  };

  private frame = () => {
    this.raf = 0;
    if (this.disposed) return;
    const moving = this.controls.update();
    this.renderer.render(this.scene, this.camera);
    if (moving || this.controls.autoRotate) this.requestRender();
  };

  /** Renders synchronously (used by tests and before snapshots). */
  renderNow(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    if (this.snapshotting) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fitCamera(false);
    this.requestRender();
  }

  setAutoRotate(on: boolean): void {
    this.controls.autoRotate = on;
    this.controls.autoRotateSpeed = 1.4;
    this.requestRender();
  }

  private appliedPose = '';

  applyPrefs(prefs: ViewerPrefs): void {
    this.renderer.toneMappingExposure = prefs.exposure;
    this.setLighting(this.isSplatContent ? 'studio' : (prefs.lighting ?? this.suggested));
    if (this.lighting === 'scan' && this.content) {
      // Unlit materials skip tone mapping, so brightness is applied as a color multiplier instead.
      for (const m of materialsOf(this.content)) {
        const basic = m as THREE.MeshBasicMaterial;
        if (basic.isMeshBasicMaterial && basic.map) basic.color.setScalar(prefs.exposure);
      }
    }
    // Re-placing, re-framing and re-baking the shadow are only needed when the pose changed. Brightness and
    // lighting changes must not reset the user's view or re-scan a million-triangle model (review M5).
    const pose = `${this.content?.uuid ?? ''}:${prefs.pitchFix}:${prefs.yaw}`;
    if (pose !== this.appliedPose) {
      this.appliedPose = pose;
      this.holder.rotation.set(THREE.MathUtils.degToRad(prefs.pitchFix), 0, 0);
      this.pivot.rotation.set(0, THREE.MathUtils.degToRad(prefs.yaw), 0);
      this.placeOnFloor();
      this.fitCamera(true);
      this.bakeShadow();
    }
    this.requestRender();
  }

  /**
   * 'scan': show textures exactly as captured (unlit, no tone mapping) — photogrammetry already contains
   * real-world light, so relighting it looks plastic. 'studio': physically based lighting.
   */
  private setLighting(mode: LightingMode): void {
    if (!this.content || mode === this.lighting) return;
    this.lighting = mode;
    this.content.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mode === 'scan') {
        if (!this.originalMaterials.has(mesh)) this.originalMaterials.set(mesh, mesh.material);
        const convert = (m: THREE.Material): THREE.Material => {
          const src = m as THREE.MeshStandardMaterial;
          return new THREE.MeshBasicMaterial({
            map: src.map ?? null,
            color: src.map ? 0xffffff : (src.color ?? new THREE.Color(0xcccccc)),
            vertexColors: src.vertexColors,
            alphaMap: src.alphaMap ?? null,
            transparent: src.transparent,
            opacity: src.opacity,
            alphaTest: src.alphaTest,
            side: src.side,
            toneMapped: false
          });
        };
        const orig = this.originalMaterials.get(mesh) ?? mesh.material;
        mesh.material = Array.isArray(orig) ? orig.map(convert) : convert(orig);
      } else {
        const orig = this.originalMaterials.get(mesh);
        if (orig) {
          const current = mesh.material;
          (Array.isArray(current) ? current : [current]).forEach((m) => m.dispose());
          mesh.material = orig;
        }
      }
    });
    if (mode === 'studio') this.originalMaterials.clear();
  }

  private bakeShadow(): void {
    if (!this.content) {
      this.shadow.hide();
      return;
    }
    const box = this.contentBox();
    const size = box.getSize(new THREE.Vector3());
    if (this.isSplatContent) {
      this.shadow.showBlob(size.x, size.z);
      return;
    }
    const footprint = Math.max(size.x, size.z, size.y * 0.35) * 1.6;
    this.shadow.bake(this.renderer, this.scene, footprint, Math.max(size.y * 0.32, 0.25), this.spark ? [this.spark] : []);
  }

  async load(source: ModelSource, prefs: ViewerPrefs): Promise<LoadInfo> {
    const token = ++this.loadToken;
    this.clearContent();
    let object: THREE.Object3D;
    let splats = 0;
    this.isSplatContent = false;

    if (source.kind === 'mannequin') {
      object = createMannequin();
    } else if (['ply-splat', 'spz', 'splat', 'ksplat', 'sog'].includes(source.format)) {
      const loaded = await this.loadSplat(source.blob, source.format, source.fileName);
      object = loaded.mesh;
      splats = loaded.count;
      this.isSplatContent = true;
    } else if (source.cacheKey && meshCache?.key === source.cacheKey) {
      object = meshCache.object.clone(true);
      this.contentShared = true;
    } else {
      const parsed = await this.loadMesh(source.blob, source.format);
      if (source.cacheKey && source.blob.size <= MESH_CACHE_MAX_BYTES) {
        normalizeUnits(parsed);
        cacheMesh(source.cacheKey, parsed);
        object = parsed.clone(true);
        this.contentShared = true;
      } else {
        object = parsed;
      }
    }
    if (token !== this.loadToken || this.disposed) {
      if (!this.contentShared) disposeObject(object);
      this.contentShared = false;
      throw new DOMException('Superseded by a newer load', 'AbortError');
    }

    // Sharpest possible textures at glancing angles (fabric weave, skin): max anisotropic filtering.
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    let maxTexture = 0;
    for (const m of materialsOf(object)) {
      for (const key of TEXTURE_KEYS) {
        const t = (m as unknown as Record<string, THREE.Texture | null | undefined>)[key];
        if (t instanceof THREE.Texture) {
          t.anisotropy = maxAniso;
          t.needsUpdate = true;
          const img = t.image as { width?: number; height?: number } | undefined;
          maxTexture = Math.max(maxTexture, img?.width ?? 0, img?.height ?? 0);
        }
      }
    }
    const suggestedLighting = this.isSplatContent ? 'studio' : suggestLighting(object);
    // Splats are fill-rate bound; meshes get full Retina density.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSplatContent ? 2 : 3));

    if (!this.isSplatContent) normalizeUnits(object);
    this.content = object;
    this.originalMaterials.clear();
    this.holder.add(object);
    this.lighting = 'studio';
    this.suggested = suggestedLighting;
    this.applyPrefs(prefs);
    const size = this.contentBox().getSize(new THREE.Vector3());
    this.controls.reset();
    this.fitCamera(true);
    this.resize();
    return {
      kind: this.isSplatContent ? 'splat' : 'mesh',
      triangles: this.isSplatContent ? 0 : countTriangles(object),
      splats,
      heightMeters: size.y,
      suggestedLighting,
      maxTexture
    };
  }

  private async loadMesh(blob: Blob, format: ModelFormat): Promise<THREE.Object3D> {
    const buffer = await blob.arrayBuffer();
    switch (format) {
      case 'glb':
      case 'gltf': {
        const [{ GLTFLoader }, { DRACOLoader }, { KTX2Loader }, { MeshoptDecoder }] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/loaders/DRACOLoader.js'),
          import('three/addons/loaders/KTX2Loader.js'),
          import('three/addons/libs/meshopt_decoder.module.js')
        ]);
        const loader = new GLTFLoader();
        const draco = new DRACOLoader().setDecoderPath(`${BASE}decoders/draco/`);
        const ktx2 = new KTX2Loader().setTranscoderPath(`${BASE}decoders/basis/`).detectSupport(this.renderer);
        loader.setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
        try {
          const gltf = await loader.parseAsync(buffer, '');
          return gltf.scene;
        } finally {
          draco.dispose();
          ktx2.dispose();
        }
      }
      case 'usdz':
      case 'usd': {
        const { USDLoader } = await import('three/addons/loaders/USDLoader.js');
        const loader = new USDLoader();
        return new Promise<THREE.Object3D>((resolve, reject) => {
          try {
            loader.parse(buffer, '', (group) => resolve(group), (err) => reject(err instanceof Error ? err : new Error(String(err))));
          } catch (e) {
            reject(e instanceof Error ? e : new Error(String(e)));
          }
        });
      }
      case 'obj': {
        const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
        const group = new OBJLoader().parse(new TextDecoder().decode(buffer));
        group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) m.material = new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.6 });
        });
        return group;
      }
      case 'ply-mesh': {
        const { PLYLoader } = await import('three/addons/loaders/PLYLoader.js');
        const geometry = new PLYLoader().parse(buffer);
        geometry.computeVertexNormals();
        const hasColor = !!geometry.getAttribute('color');
        return new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({ color: hasColor ? '#ffffff' : '#c9ccd2', vertexColors: hasColor, roughness: 0.7 })
        );
      }
      default:
        throw new Error(`Unsupported 3D format: ${format}`);
    }
  }

  private async loadSplat(blob: Blob, format: ModelFormat, fileName: string): Promise<{ mesh: THREE.Object3D; count: number }> {
    const spark = await import('@sparkjsdev/spark');
    if (!this.spark) {
      this.spark = new spark.SparkRenderer({ renderer: this.renderer, onDirty: this.requestRender }) as unknown as THREE.Object3D & {
        dispose?: () => void;
      };
      this.scene.add(this.spark);
    }
    const typeMap: Partial<Record<ModelFormat, string>> = {
      'ply-splat': spark.SplatFileType.PLY,
      spz: spark.SplatFileType.SPZ,
      splat: spark.SplatFileType.SPLAT,
      ksplat: spark.SplatFileType.KSPLAT,
      sog: spark.SplatFileType.PCSOGSZIP
    };
    const mesh = new spark.SplatMesh({
      fileBytes: new Uint8Array(await blob.arrayBuffer()),
      fileType: typeMap[format] as (typeof spark.SplatFileType)[keyof typeof spark.SplatFileType],
      fileName
    });
    await mesh.initialized;
    const count = (mesh as unknown as { numSplats?: number }).numSplats ?? 0;
    return { mesh: mesh as unknown as THREE.Object3D, count };
  }

  private contentBox(): THREE.Box3 {
    if (!this.content) return new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.2), new THREE.Vector3(0.3, 1.75, 0.2));
    this.scene.updateMatrixWorld(true);
    const splat = this.content as unknown as { getBoundingBox?: (centersOnly?: boolean) => THREE.Box3 };
    if (this.isSplatContent && typeof splat.getBoundingBox === 'function') {
      const local = splat.getBoundingBox(true).clone();
      return local.applyMatrix4(this.content.matrixWorld);
    }
    return new THREE.Box3().setFromObject(this.content, true);
  }

  /** Centers the content horizontally and stands it on the floor (y = 0). */
  private placeOnFloor(): void {
    if (!this.content) return;
    this.content.position.set(0, 0, 0);
    const box = this.contentBox();
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    // Offset in world space, converted to the holder's local space.
    const worldOffset = new THREE.Vector3(-center.x, -box.min.y, -center.z);
    const inv = new THREE.Matrix4().copy(this.holder.matrixWorld).invert();
    const origin = new THREE.Vector3().applyMatrix4(inv);
    const local = worldOffset.clone().applyMatrix4(inv).sub(origin);
    this.content.position.copy(local);
    this.scene.updateMatrixWorld(true);
  }

  private fitCamera(resetAngle: boolean): void {
    const box = this.contentBox();
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const height = Math.max(size.y, 0.2);
    const width = Math.max(size.x, size.z, 0.2);
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect);
    const distV = height / 2 / Math.tan(vFov / 2);
    const distH = width / 2 / Math.tan(hFov / 2);
    const dist = Math.max(distV, distH) * 1.12 + size.z / 2;
    this.homeDistance = dist;
    this.homeTarget.copy(center);
    this.controls.minDistance = dist * 0.25;
    this.controls.maxDistance = dist * 2.5;
    this.camera.near = Math.max(0.005, dist / 200);
    this.camera.far = dist * 20;
    this.camera.updateProjectionMatrix();

    this.keyLight.target.position.copy(center);
    this.keyLight.target.updateMatrixWorld();

    if (resetAngle) {
      this.controls.target.copy(center);
      this.camera.position.set(center.x, center.y + height * 0.06, center.z + dist);
      this.camera.lookAt(center);
      this.controls.update();
    }
  }

  resetView(): void {
    this.controls.target.copy(this.homeTarget);
    this.camera.position.set(this.homeTarget.x, this.homeTarget.y, this.homeTarget.z + this.homeDistance);
    this.controls.update();
    this.requestRender();
  }

  /** Front-facing PNG (transparent background) for thumbnails and the lookbook. */
  private snapshotQueue: Promise<unknown> = Promise.resolve();
  private snapshotting = false;

  /**
   * Renders the model into a transparent PNG. Calls are queued: a snapshot temporarily resizes the shared
   * renderer and camera, so two at once would capture each other's state (review M7).
   */
  snapshot(width = 600, height = 800): Promise<Blob> {
    const run = this.snapshotQueue.then(() => this.renderSnapshot(width, height));
    this.snapshotQueue = run.catch(() => undefined);
    return run;
  }

  private async renderSnapshot(width: number, height: number): Promise<Blob> {
    const canvas = this.renderer.domElement;
    const prevW = canvas.width;
    const prevH = canvas.height;
    const prevPos = this.camera.position.clone();
    const prevTarget = this.controls.target.clone();
    const prevAspect = this.camera.aspect;
    const prevRatio = this.renderer.getPixelRatio();
    const prevAuto = this.controls.autoRotate;
    this.controls.autoRotate = false;
    // Hold container resizes until the capture is done: a resize mid-capture would clear the frame.
    this.snapshotting = true;
    try {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.fitCamera(true);
      this.renderer.render(this.scene, this.camera);
      if (this.isSplatContent) {
        // Spark sorts splats in a worker for the new camera and streams detail in; keep rendering until
        // the frame has content and has stopped filling in (at least 4 frames, at most 4 s).
        let prev = this.drawnCoverage();
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 100));
          this.renderer.render(this.scene, this.camera);
          const cov = this.drawnCoverage();
          if (i >= 3 && cov > 0.002 && cov <= prev * 1.01) break;
          prev = Math.max(prev, cov);
        }
      }
      // Read the pixels right after rendering, in the same task. canvas.toBlob() on a WebGL canvas may read the
      // drawing buffer later (WebKit does), after it was presented and cleared, giving a blank poster.
      this.renderer.render(this.scene, this.camera);
      const frame = this.readFrame();
      return await new Promise<Blob>((resolve, reject) =>
        frame.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not capture the 3D view.'))), 'image/png')
      );
    } finally {
      this.snapshotting = false;
      this.renderer.setPixelRatio(prevRatio);
      this.renderer.setSize(prevW / prevRatio, prevH / prevRatio, false);
      this.camera.aspect = prevAspect;
      this.camera.updateProjectionMatrix();
      this.fitCamera(false);
      this.camera.position.copy(prevPos);
      this.controls.target.copy(prevTarget);
      this.controls.autoRotate = prevAuto;
      this.controls.update();
      this.resize();
    }
  }

  /** Fraction of non-transparent pixels in the current frame — used by tests to prove something rendered. */
  coverage(): number {
    this.renderNow();
    return this.drawnCoverage();
  }

  /** Copies the WebGL drawing buffer into a 2D canvas (flipped upright, alpha un-premultiplied). */
  private readFrame(): HTMLCanvasElement {
    const gl = this.renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const premultiplied = gl.getContextAttributes()?.premultipliedAlpha !== false;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('Could not capture the 3D view.');
    const img = ctx.createImageData(w, h);
    const dst = img.data;
    const row = w * 4;
    for (let y = 0; y < h; y++) {
      const from = (h - 1 - y) * row;
      const to = y * row;
      for (let x = 0; x < row; x += 4) {
        const a = px[from + x + 3]!;
        const k = premultiplied && a > 0 && a < 255 ? 255 / a : 1;
        dst[to + x] = px[from + x]! * k;
        dst[to + x + 1] = px[from + x + 1]! * k;
        dst[to + x + 2] = px[from + x + 2]! * k;
        dst[to + x + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }

  /** Samples the drawing buffer as it is right now (call in the same task as a render). */
  private drawnCoverage(): number {
    const gl = this.renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let filled = 0;
    for (let i = 3; i < px.length; i += 16) if ((px[i] ?? 0) > 20) filled++;
    return filled / (px.length / 16);
  }

  private clearContent(): void {
    if (this.content && this.lighting === 'scan') this.setLighting('studio');
    this.lighting = 'studio';
    if (this.content) {
      this.holder.remove(this.content);
      // A clone of the cached scan shares its geometry and textures: leave those for the cache to free.
      if (!this.contentShared) disposeObject(this.content);
      this.content = null;
    }
    this.contentShared = false;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.controls.removeEventListener('change', this.requestRender);
    this.controls.dispose();
    this.clearContent();
    if (this.spark) {
      this.scene.remove(this.spark);
      this.spark.dispose?.();
      this.spark = null;
    }
    this.scene.environment?.dispose();
    this.shadow.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
