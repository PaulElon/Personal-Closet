import * as THREE from 'three';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';

// Soft "contact" shadow under a standing person, the way product photographers ground a subject:
// the scene is rendered once from below into a depth-darkness texture, blurred twice, and laid on the
// floor. It's baked only when the model or its orientation changes, so it costs nothing per frame
// (important on iPhone) and looks far softer than a shadow map. Technique: three.js
// examples/webgl_shadow_contact.html, adapted for render-on-demand.

const RES = 512;

export class ContactShadow {
  readonly group = new THREE.Group();
  private plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private blurPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private target = new THREE.WebGLRenderTarget(RES, RES);
  private targetBlur = new THREE.WebGLRenderTarget(RES, RES);
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private depthMaterial: THREE.MeshDepthMaterial;
  private hBlur = new THREE.ShaderMaterial(HorizontalBlurShader);
  private vBlur = new THREE.ShaderMaterial(VerticalBlurShader);
  private blob: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    this.target.texture.generateMipmaps = false;
    this.targetBlur.texture.generateMipmaps = false;
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2);
    this.plane = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.target.texture, transparent: true, depthWrite: false, opacity: 0.7 }));
    this.plane.renderOrder = 1;
    this.plane.scale.y = -1; // the texture is captured from below
    this.blurPlane = new THREE.Mesh(geo, this.hBlur);
    this.blurPlane.visible = false;
    this.camera.rotation.x = Math.PI / 2; // look up at the model from the floor

    this.depthMaterial = new THREE.MeshDepthMaterial();
    const darkness = { value: 1.35 };
    this.depthMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.darkness = darkness;
      shader.fragmentShader = `uniform float darkness;\n${shader.fragmentShader.replace(
        'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );'
      )}`;
    };
    this.depthMaterial.depthTest = false;
    this.depthMaterial.depthWrite = false;
    this.hBlur.depthTest = false;
    this.vBlur.depthTest = false;

    // Gaussian splats don't render into a depth pass, so they get a soft elliptical shadow instead.
    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, depthWrite: false, opacity: 0.55 })
    );
    this.blob.renderOrder = 1;
    this.blob.visible = false;

    // Draw shadows before everything else: splats don't write depth, so a later floor shadow would paint over them.
    this.plane.renderOrder = -1;
    this.blob.renderOrder = -1;
    this.group.add(this.plane, this.blurPlane, this.camera, this.blob);
    this.group.position.y = 0.001;
  }

  /** Splats: show the soft blob sized to the footprint instead of a rendered shadow. */
  showBlob(width: number, depth: number): void {
    this.plane.visible = false;
    this.blob.visible = true;
    this.blob.scale.set(Math.max(width, 0.3) * 1.3, 1, Math.max(depth, 0.25) * 1.6);
  }

  hide(): void {
    this.plane.visible = false;
    this.blob.visible = false;
  }

  /**
   * Re-bakes the shadow for whatever is in `scene` right now.
   * @param size floor footprint (m) covered by the shadow texture
   * @param height how far above the floor geometry still darkens the floor (m)
   */
  bake(renderer: THREE.WebGLRenderer, scene: THREE.Scene, size: number, height: number, hideDuring: THREE.Object3D[] = []): void {
    this.blob.visible = false;
    this.plane.scale.set(size, -1, size);
    this.blurPlane.scale.set(size, 1, size);
    const half = size / 2;
    Object.assign(this.camera, { left: -half, right: half, top: half, bottom: -half, near: 0, far: height });
    this.camera.updateProjectionMatrix();

    const prev = {
      background: scene.background,
      override: scene.overrideMaterial,
      target: renderer.getRenderTarget(),
      clearAlpha: renderer.getClearAlpha(),
      toneMapping: renderer.toneMapping
    };
    const hidden = hideDuring.filter((o) => o.visible);
    hidden.forEach((o) => (o.visible = false));
    this.plane.visible = false;
    scene.background = null;
    scene.overrideMaterial = this.depthMaterial;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearAlpha(0);

    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
    scene.overrideMaterial = prev.override;

    this.blur(renderer, 5);
    this.blur(renderer, 2);

    renderer.setRenderTarget(prev.target);
    renderer.setClearAlpha(prev.clearAlpha);
    renderer.toneMapping = prev.toneMapping;
    scene.background = prev.background;
    hidden.forEach((o) => (o.visible = true));
    this.plane.visible = true;
  }

  private blur(renderer: THREE.WebGLRenderer, amount: number): void {
    this.blurPlane.visible = true;
    this.blurPlane.material = this.hBlur;
    this.hBlur.uniforms.tDiffuse!.value = this.target.texture;
    this.hBlur.uniforms.h!.value = amount / 256;
    renderer.setRenderTarget(this.targetBlur);
    renderer.render(this.blurPlane, this.camera);

    this.blurPlane.material = this.vBlur;
    this.vBlur.uniforms.tDiffuse!.value = this.targetBlur.texture;
    this.vBlur.uniforms.v!.value = amount / 256;
    renderer.setRenderTarget(this.target);
    renderer.render(this.blurPlane, this.camera);
    this.blurPlane.visible = false;
  }

  dispose(): void {
    this.target.dispose();
    this.targetBlur.dispose();
    this.plane.geometry.dispose();
    this.plane.material.dispose();
    this.depthMaterial.dispose();
    this.hBlur.dispose();
    this.vBlur.dispose();
    this.blob.geometry.dispose();
    this.blob.material.map?.dispose();
    this.blob.material.dispose();
  }
}

function radialTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
