import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ModelFormat, ViewerPrefs } from '../lib/types';
import { createMannequin } from './mannequin';

// One reusable WebGL viewer for people: meshes (GLB/glTF/USDZ/OBJ/PLY) and Gaussian splats (via Spark).
// - Renders on demand (no idle render loop → battery friendly on iPhone).
// - Transparent canvas so the surrounding "mirror" styling shows through; posters come out as PNGs with alpha.
// - Disposes GPU memory aggressively: iOS Safari only allows a few live WebGL contexts.

export type ModelSource = { kind: 'mannequin' } | { kind: 'file'; blob: Blob; format: ModelFormat; fileName: string };

export interface LoadInfo {
  kind: 'mesh' | 'splat';
  triangles: number;
  splats: number;
  heightMeters: number;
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
  private ground: THREE.Mesh;
  private keyLight: THREE.DirectionalLight;
  private spark: (THREE.Object3D & { dispose?: () => void }) | null = null;
  private resizeObserver: ResizeObserver;
  private raf = 0;
  private disposed = false;
  private homeDistance = 4;
  private homeTarget = new THREE.Vector3(0, 0.9, 0);
  private loadToken = 0;
  private isSplatContent = false;
  onContextLost?: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
    this.keyLight.position.set(1.6, 3.2, 2.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.radius = 6;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.ground = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), new THREE.ShadowMaterial({ opacity: 0.18 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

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

  applyPrefs(prefs: ViewerPrefs): void {
    this.holder.rotation.set(THREE.MathUtils.degToRad(prefs.pitchFix), 0, 0);
    this.pivot.rotation.set(0, THREE.MathUtils.degToRad(prefs.yaw), 0);
    this.renderer.toneMappingExposure = prefs.exposure;
    this.placeOnFloor();
    this.fitCamera(true);
    this.requestRender();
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
    } else {
      object = await this.loadMesh(source.blob, source.format);
    }
    if (token !== this.loadToken || this.disposed) {
      disposeObject(object);
      throw new DOMException('Superseded by a newer load', 'AbortError');
    }

    object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });
    this.content = object;
    this.holder.add(object);
    this.ground.visible = !this.isSplatContent;
    this.applyPrefs(prefs);
    const size = this.contentBox().getSize(new THREE.Vector3());
    this.controls.reset();
    this.fitCamera(true);
    this.requestRender();
    return {
      kind: this.isSplatContent ? 'splat' : 'mesh',
      triangles: this.isSplatContent ? 0 : countTriangles(object),
      splats,
      heightMeters: size.y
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

    const shadowSize = Math.max(width, height) * 0.9;
    const cam = this.keyLight.shadow.camera;
    cam.left = -shadowSize;
    cam.right = shadowSize;
    cam.top = shadowSize;
    cam.bottom = -shadowSize;
    cam.near = 0.1;
    cam.far = 20;
    cam.updateProjectionMatrix();
    this.keyLight.target.position.copy(center);
    this.keyLight.target.updateMatrixWorld();
    this.ground.scale.setScalar(Math.max(width, 0.6) * 1.2);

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
  async snapshot(width = 600, height = 800): Promise<Blob> {
    const canvas = this.renderer.domElement;
    const prevW = canvas.width;
    const prevH = canvas.height;
    const prevPos = this.camera.position.clone();
    const prevTarget = this.controls.target.clone();
    const prevAspect = this.camera.aspect;
    const prevRatio = this.renderer.getPixelRatio();
    const prevAuto = this.controls.autoRotate;
    this.controls.autoRotate = false;

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.fitCamera(true);
    this.renderer.render(this.scene, this.camera);
    if (this.isSplatContent) {
      // Spark sorts splats in a worker for the new camera; wait until the frame actually contains them.
      for (let i = 0; i < 30 && this.drawnCoverage() < 0.002; i++) {
        await new Promise((r) => setTimeout(r, 100));
        this.renderer.render(this.scene, this.camera);
      }
    }
    // toBlob snapshots the drawing buffer synchronously, so it must directly follow a render.
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not capture the 3D view.'))), 'image/png')
    );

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
    return blob;
  }

  /** Fraction of non-transparent pixels in the current frame — used by tests to prove something rendered. */
  coverage(): number {
    this.renderNow();
    return this.drawnCoverage();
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
    if (this.content) {
      this.holder.remove(this.content);
      disposeObject(this.content);
      this.content = null;
    }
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
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
