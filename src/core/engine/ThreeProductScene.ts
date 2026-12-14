import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CameraPreset, ProductModelVariant } from '../types/product';

export interface SceneSnapshotRequest {
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

/**
 * Product-agnostic Three.js 3D viewport engine.
 * Supports GLB caching, dynamic CanvasTexture updates, node visibility rules (e.g. No Frame),
 * camera presets, and offscreen multi-angle snapshots for PDF generation.
 */
export class ThreeProductScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private loader = new GLTFLoader();
  private modelCache = new Map<string, THREE.Group>();
  private activeRoot: THREE.Group | null = null;
  private activeModelId: string | null = null;
  private activeVariant: ProductModelVariant | null = null;
  private canvasTexture: THREE.CanvasTexture | null = null;
  private ledLight: THREE.PointLight;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver;
  private animTargetPos: THREE.Vector3 | null = null;
  private animTargetLook: THREE.Vector3 | null = null;
  private disposed = false;

  constructor(
    container: HTMLElement,
    options?: { interactive?: boolean; backgroundHex?: number },
  ) {
    this.container = container;
    const width = Math.max(container.clientWidth, 120);
    const height = Math.max(container.clientHeight, 120);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    if (options?.backgroundHex !== undefined) {
      this.scene.background = new THREE.Color(options.backgroundHex);
    }

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 50);
    this.camera.position.set(2.4, 2.0, 2.6);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 1.4;
    this.controls.maxDistance = 8.5;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.target.set(0, 1.05, 0);
    this.controls.enabled = options?.interactive ?? true;

    // Studio Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xe4e4e7, 1.35);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.6);
    keyLight.position.set(4, 7, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.75);
    fillLight.position.set(-4, 3, -4);
    this.scene.add(fillLight);

    // Optional LED frame under-canopy accent light
    this.ledLight = new THREE.PointLight(0xfef08a, 0, 5, 1.5);
    this.ledLight.position.set(0, 1.7, 0);
    this.scene.add(this.ledLight);

    // Subtle ground shadow catcher
    const shadowGeo = new THREE.PlaneGeometry(10, 10);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.14 });
    const shadowFloor = new THREE.Mesh(shadowGeo, shadowMat);
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = 0;
    shadowFloor.receiveShadow = true;
    this.scene.add(shadowFloor);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 80);
    const height = Math.max(this.container.clientHeight, 80);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    if (this.animTargetPos && this.animTargetLook) {
      this.camera.position.lerp(this.animTargetPos, 0.14);
      this.controls.target.lerp(this.animTargetLook, 0.14);
      if (
        this.camera.position.distanceTo(this.animTargetPos) < 0.02 &&
        this.controls.target.distanceTo(this.animTargetLook) < 0.02
      ) {
        this.camera.position.copy(this.animTargetPos);
        this.controls.target.copy(this.animTargetLook);
        this.animTargetPos = null;
        this.animTargetLook = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  async loadModel(variant: ProductModelVariant): Promise<void> {
    if (this.activeModelId === variant.id && this.activeRoot) {
      return;
    }

    let root = this.modelCache.get(variant.id);
    if (!root) {
      const gltf = await this.loader.loadAsync(variant.glbUrl);
      root = gltf.scene;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });
      this.modelCache.set(variant.id, root);
    }

    if (this.disposed) return;

    if (this.activeRoot) {
      this.scene.remove(this.activeRoot);
    }

    this.activeRoot = root;
    this.activeModelId = variant.id;
    this.activeVariant = variant;
    this.scene.add(root);

    // Adjust camera distance smoothly for the selected tent footprint
    const scale = variant.cameraDistance / 3.15;
    this.camera.position.set(2.95 * scale, 2.35 * scale, 3.2 * scale);
    this.controls.target.set(0, variant.cameraTargetY, 0);
    this.controls.update();

    if (this.canvasTexture) {
      this.bindTextureToModel(this.canvasTexture, variant);
    }
  }

  private bindTextureToModel(tex: THREE.CanvasTexture, variant: ProductModelVariant): void {
    if (!this.activeRoot) return;
    this.activeRoot.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat || !(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
        const std = mat as THREE.MeshStandardMaterial;
        if (variant.customizableMaterialNames.includes(std.name)) {
          std.map = tex;
          std.color.setHex(0xffffff);
          std.roughness = 0.78;
          std.metalness = 0.04;
          std.needsUpdate = true;
        } else if (variant.innerMaterialNames?.includes(std.name)) {
          std.color.setHex(0xf4f4f5);
          std.roughness = 0.9;
          std.needsUpdate = true;
        }
      }
    });
  }

  updateFabricTexture(uvCanvas: HTMLCanvasElement): void {
    if (!this.canvasTexture) {
      this.canvasTexture = new THREE.CanvasTexture(uvCanvas);
      this.canvasTexture.flipY = false;
      this.canvasTexture.colorSpace = THREE.SRGBColorSpace;
      this.canvasTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    }
    this.canvasTexture.needsUpdate = true;

    if (this.activeVariant) {
      this.bindTextureToModel(this.canvasTexture, this.activeVariant);
    }
  }

  applyFrameOptions(frameOption: string): void {
    if (!this.activeRoot || !this.activeVariant) return;
    const showFrame = frameOption !== 'no_frame';
    const isLed = frameOption === 'led_frame';

    this.activeRoot.traverse((obj) => {
      const lower = obj.name.toLowerCase();
      if (this.activeVariant?.frameNodePatterns.some((pat) => lower.includes(pat))) {
        obj.visible = showFrame;
      }
    });

    this.ledLight.intensity = isLed ? 2.6 : 0;
  }

  setCameraPreset(preset: CameraPreset, instant = false): void {
    const scale = this.activeVariant ? this.activeVariant.cameraDistance / 3.15 : 1;
    const pos = new THREE.Vector3(
      preset.position[0] * scale,
      preset.position[1] * scale,
      preset.position[2] * scale,
    );
    const target = new THREE.Vector3(
      preset.target[0],
      this.activeVariant?.cameraTargetY ?? preset.target[1],
      preset.target[2],
    );

    if (instant) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.animTargetPos = null;
      this.animTargetLook = null;
    } else {
      this.animTargetPos = pos;
      this.animTargetLook = target;
    }
  }

  captureCurrentDataUrl(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  captureMultiAngleSnapshots(presets: CameraPreset[]): Array<{ label: string; dataUrl: string }> {
    const prevPos = this.camera.position.clone();
    const prevTarget = this.controls.target.clone();
    const results: Array<{ label: string; dataUrl: string }> = [];

    for (const preset of presets) {
      this.setCameraPreset(preset, true);
      this.renderer.render(this.scene, this.camera);
      results.push({
        label: `${preset.label} View`,
        dataUrl: this.renderer.domElement.toDataURL('image/png'),
      });
    }

    this.camera.position.copy(prevPos);
    this.controls.target.copy(prevTarget);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    return results;
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.canvasTexture?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
