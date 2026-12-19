import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getOptimalPixelRatio,
  getOptimalPostScale,
  isTouchDevice,
} from './roomConfig';
import { createStylePostMaterial, type StyleShaderUniforms } from './shaders';
import { createRoomTextures, type RoomTextureSet } from './textures';

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SharedGpuCache {
  public readonly isSoftwareGl: boolean;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly envTexture: THREE.Texture;
  public readonly textures: RoomTextureSet;
  public readonly postScene: THREE.Scene;
  public readonly postCamera: THREE.OrthographicCamera;
  public readonly postUniforms: StyleShaderUniforms;
  public readonly sparkGeo: THREE.SphereGeometry;
  public readonly sparkMaterials: THREE.MeshBasicMaterial[];

  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private lastRw = 0;
  private lastRh = 0;
  private contextLostListeners = new Set<(e: Event) => void>();
  private contextRestoredListeners = new Set<() => void>();

  constructor() {
    this.isSoftwareGl = detectSoftwareWebGL();
    const isMobile = isTouchDevice();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    this.renderer.setPixelRatio(getOptimalPixelRatio(this.isSoftwareGl));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const dom = this.renderer.domElement;
    dom.style.display = 'block';
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Pre-generate studio environment map ONCE for all 3 rooms
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Shared procedural textures for Wish Tree & Secret Santa rooms
    this.textures = createRoomTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Single shared NPR post-processing pipeline & cached shader program
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const { material, uniforms } = createStylePostMaterial(isMobile);
    this.postUniforms = uniforms;
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

    // Shared pooled fireworks geometry & materials (zero per-burst GC allocations)
    this.sparkGeo = new THREE.SphereGeometry(0.085, 6, 5);
    const sparkPalette = ['#ff5f6d', '#ffd452', '#52e09d', '#62b8ff', '#d180ff', '#fff0b3'];
    this.sparkMaterials = sparkPalette.map((hex) => new THREE.MeshBasicMaterial({ color: hex }));
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLostListeners.forEach((cb) => cb(e));
  };

  private handleContextRestored = (): void => {
    this.contextRestoredListeners.forEach((cb) => cb());
  };

  public subscribeContextEvents(
    onLost: (e: Event) => void,
    onRestored: () => void,
  ): () => void {
    this.contextLostListeners.add(onLost);
    this.contextRestoredListeners.add(onRestored);
    return () => {
      this.contextLostListeners.delete(onLost);
      this.contextRestoredListeners.delete(onRestored);
    };
  }

  public attachTo(container: HTMLElement): void {
    const dom = this.renderer.domElement;
    if (dom.parentNode !== container) {
      container.appendChild(dom);
    }
  }

  public isSharedTexture(tex: THREE.Texture): boolean {
    const t = this.textures;
    return (
      tex === t.woodFloor ||
      tex === t.woodBump ||
      tex === t.rugMain ||
      tex === t.rugSmall ||
      tex === t.wallPlaster ||
      tex === t.parchment ||
      tex === t.contactShadow
    );
  }

  public resizeFor(container: HTMLElement): { width: number; height: number } {
    const width = Math.max(container.clientWidth || window.innerWidth, 1);
    const height = Math.max(container.clientHeight || window.innerHeight, 1);
    const pr = getOptimalPixelRatio(this.isSoftwareGl);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height, false);

    const postScale = getOptimalPostScale();
    const rw = Math.max(1, Math.floor(width * pr * postScale));
    const rh = Math.max(1, Math.floor(height * pr * postScale));
    if (rw !== this.lastRw || rh !== this.lastRh || !this.renderTarget) {
      this.lastRw = rw;
      this.lastRh = rh;
      if (this.renderTarget) {
        this.renderTarget.depthTexture?.dispose();
        this.renderTarget.dispose();
      }
      const depthTex = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType);
      this.renderTarget = new THREE.WebGLRenderTarget(rw, rh, {
        depthTexture: depthTex,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
      this.postUniforms.tColor.value = this.renderTarget.texture;
      this.postUniforms.tDepth.value = depthTex;
      this.postUniforms.uResolution.value.set(rw, rh);
    }
    return { width, height };
  }

  public render(
    scene: THREE.Scene,
    camera: THREE.Camera,
    styleIndex: number,
    bgColorHex: string,
    tSec: number,
    exposure = 0.86,
    overlayScene?: THREE.Scene,
  ): void {
    this.renderer.toneMappingExposure = exposure;
    this.postUniforms.uStyle.value = styleIndex;
    this.postUniforms.uBgColor.value.set(bgColorHex);
    this.postUniforms.uTime.value = tSec;

    if (styleIndex > 0 && this.renderTarget) {
      this.renderer.setRenderTarget(this.renderTarget);
      this.renderer.render(scene, camera);
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.postScene, this.postCamera);
    } else {
      this.renderer.render(scene, camera);
    }

    // Crisp unstyled overlay pass (used for Town building/cottage labels so NPR styles never affect text!)
    if (overlayScene) {
      const prevAutoClear = this.renderer.autoClear;
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(overlayScene, camera);
      this.renderer.autoClear = prevAutoClear;
    }
  }

  public dispose(): void {
    const dom = this.renderer.domElement;
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.sparkGeo.dispose();
    this.sparkMaterials.forEach((m) => m.dispose());
    this.envTexture.dispose();
    this.textures.dispose();
    if (this.renderTarget) {
      this.renderTarget.depthTexture?.dispose();
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
    this.postScene.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | undefined;
      if (mat?.dispose) mat.dispose();
    });
    this.renderer.dispose();
    if (dom.parentNode) dom.parentNode.removeChild(dom);
  }
}

let sharedGpuInstance: SharedGpuCache | null = null;

export function getSharedGpu(): SharedGpuCache {
  if (!sharedGpuInstance) {
    sharedGpuInstance = new SharedGpuCache();
  }
  return sharedGpuInstance;
}

export function disposeSharedGpu(): void {
  if (sharedGpuInstance) {
    sharedGpuInstance.dispose();
    sharedGpuInstance = null;
  }
}
