import * as THREE from 'three';
import type { TownProfileRecord, TownStateRecord } from '../types/town';
import type { GarlandMode, TimeOfDay } from '../types/wishlist';
import {
  buildTownEnvironment,
  populateTown,
  type BuiltTownRefs,
  type TownInteractiveTarget,
} from './buildTown';
import { getSharedGpu, type SharedGpuCache } from './gpuCache';
import {
  getAutoTimeOfDay,
  getOptimalShadowMapSize,
  isTouchDevice,
  SKY_PALETTES,
} from './roomConfig';

export interface TownEngineCallbacks {
  onInteract: (target: TownInteractiveTarget) => void;
  onHoverChange: (label: string | null) => void;
  onWebGLContextLost?: () => void;
  onWebGLContextRestored?: () => void;
}

interface FireworkSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

export class TownEngine {
  private container: HTMLElement;
  private callbacks: TownEngineCallbacks;
  private gpu: SharedGpuCache;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private labelScene: THREE.Scene;
  private labelPivot: THREE.Group;
  private camera: THREE.OrthographicCamera;
  private pivot: THREE.Group;
  private refs: BuiltTownRefs;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private bgColorHex = '#3b465c';
  private styleIndex = 0;
  private garlandMode: GarlandMode = 'twinkle';

  private frameId = 0;
  private isDisposed = false;
  private isActive = false;
  private unsubContext: (() => void) | null = null;
  private lastTimestamp = 0;
  private rotationY = 0;
  private rotationVel = 0;
  private targetRotationY: number | null = null;
  private zoom = 1.0;
  private targetZoom = 1.0;
  private dragging = false;
  private lastPointerX = 0;
  private dragMoved = 0;
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;
  private stormLevel = 0;
  private lastHoverAt = 0;
  private lastHoverLabel: string | null = null;
  private dataKey = '';
  private fireworksTimer = 2.8;
  private hasAutoFireworks = false;

  private sparks: FireworkSpark[] = [];
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();

  constructor(container: HTMLElement, callbacks: TownEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.gpu = getSharedGpu();
    this.renderer = this.gpu.renderer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#3b465c');
    this.scene.fog = new THREE.Fog('#3b465c', 36, 74);
    this.scene.environment = this.gpu.envTexture;
    this.scene.environmentIntensity = 0.28;

    this.camera = new THREE.OrthographicCamera();
    this.camera.position.set(22, 17, 22);
    this.camera.lookAt(0, 1.0, 0);

    this.hemiLight = new THREE.HemisphereLight('#d9e6fa', '#4d586e', 0.56);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#ffecd1', 0.62);
    this.keyLight.position.set(12, 18, 12);
    this.keyLight.castShadow = !this.gpu.isSoftwareGl;
    const shadowSize = getOptimalShadowMapSize();
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 16;
    this.keyLight.shadow.camera.bottom = -16;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 48;
    this.keyLight.shadow.bias = -0.0008;
    this.keyLight.shadow.normalBias = 0.045;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight('#b9d0f2', 0.24);
    this.fillLight.position.set(-14, 10, -10);
    this.scene.add(this.fillLight);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.refs = buildTownEnvironment();
    this.pivot.add(this.refs.root);

    // Separate overlay scene rendered AFTER NPR shaders so town labels stay razor-sharp & unstyled
    this.labelScene = new THREE.Scene();
    this.labelPivot = new THREE.Group();
    this.labelPivot.add(this.refs.labelsGroup);
    this.labelScene.add(this.labelPivot);

    this.applyLighting(getAutoTimeOfDay());
    this.setActive(true);
  }

  public setActive(active: boolean): void {
    if (this.isDisposed || this.isActive === active) return;
    this.isActive = active;
    if (active) {
      this.gpu.attachTo(this.container);
      this.handleResize();
      this.bindEvents();
      this.lastTimestamp = performance.now();
      this.tick(this.lastTimestamp);
    } else {
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      this.dragging = false;
      this.activePointers.clear();
      this.lastPinchDist = null;
      this.unbindEvents();
      this.callbacks.onHoverChange(null);
    }
  }

  public setStyleIndex(idx: number): void {
    this.styleIndex = Math.max(0, Math.min(3, Math.round(idx)));
  }

  public setGarlandMode(mode: GarlandMode): void {
    this.garlandMode = mode;
  }

  public triggerBlizzard(): void {
    this.stormLevel = 1.0;
  }

  public rotateByStep(deltaRadians: number): void {
    this.targetRotationY = this.rotationY + deltaRadians;
    this.rotationVel = 0;
  }

  public adjustZoom(factor: number): void {
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * factor, 0.72, 2.5);
  }

  public triggerFireworks(): void {
    const cx = (Math.random() - 0.5) * 8;
    const cz = (Math.random() - 0.5) * 6;
    const count = isTouchDevice() ? 22 : 42;
    const pool = this.gpu.sparkMaterials;
    for (let i = 0; i < count; i++) {
      const mat = pool[i % pool.length];
      const mesh = new THREE.Mesh(this.gpu.sparkGeo, mat);
      mesh.position.set(cx, 6.2 + Math.random() * 1.4, cz);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          2.0 + Math.random() * 4.5,
          (Math.random() - 0.5) * 7,
        ),
        life: 1.5 + Math.random() * 0.6,
      });
    }
  }

  public syncTown(
    state: TownStateRecord,
    profiles: TownProfileRecord[],
    currentUid: string | null,
  ): void {
    this.hasAutoFireworks = state.decorFireworks;
    const nextKey = JSON.stringify([
      currentUid,
      state.factoryLv,
      state.bakeryLv,
      state.postLv,
      state.workshopLv,
      state.observatoryLv,
      state.stableLv,
      state.decorRink,
      state.decorArch,
      state.decorSnowmen,
      state.decorLanterns,
      state.decorTrain,
      state.decorFireworks,
      profiles.map((p) => [p.uid, p.displayName, p.cottageLv, p.cottageRoofColor, p.cottageWallColor]),
    ]);
    if (nextKey === this.dataKey) return;
    this.dataKey = nextKey;
    populateTown(this.refs, state, profiles, currentUid);
  }

  private applyLighting(part: TimeOfDay): void {
    const p = SKY_PALETTES[part];
    this.bgColorHex = p.background;
    this.scene.background = new THREE.Color(p.background);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(p.background);
    }
    this.keyLight.color.set(p.keyColor);
    this.keyLight.intensity = p.keyIntensity * 1.25;
    this.fillLight.intensity = p.fillIntensity * 1.2;
    this.hemiLight.color.set(p.hemiSky);
    this.hemiLight.groundColor.set(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity * 1.3;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerCancel);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('resize', this.handleResize);
    this.unsubContext = this.gpu.subscribeContextEvents(
      this.onContextLost,
      this.onContextRestored,
    );
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerCancel);
    dom.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.handleResize);
    if (this.unsubContext) {
      this.unsubContext();
      this.unsubContext = null;
    }
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onWebGLContextLost?.();
  };

  private onContextRestored = (): void => {
    this.callbacks.onWebGLContextRestored?.();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    this.adjustZoom(factor);
  };

  private getPinchDistance(): number | null {
    if (this.activePointers.size < 2) return null;
    const pts = Array.from(this.activePointers.values());
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  private pickInteractive(event: PointerEvent): TownInteractiveTarget | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this._ndc.y = -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(
      [this.refs.labelsGroup, this.refs.buildingsGroup, this.refs.cottagesGroup],
      true,
    );
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (cur.userData.interactive) return cur.userData.interactive as TownInteractiveTarget;
        cur = cur.parent;
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.renderer.domElement.setPointerCapture(e.pointerId);
    if (this.activePointers.size >= 2) {
      this.dragging = false;
      this.lastPinchDist = this.getPinchDistance();
      return;
    }
    this.dragging = true;
    this.targetRotationY = null;
    this.lastPointerX = e.clientX;
    this.dragMoved = 0;
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (this.activePointers.size >= 2) {
      const dist = this.getPinchDistance();
      if (dist !== null && this.lastPinchDist !== null && this.lastPinchDist > 8) {
        this.adjustZoom(dist / this.lastPinchDist);
        this.dragMoved = 99;
      }
      this.lastPinchDist = dist;
      return;
    }
    if (this.dragging) {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.dragMoved += Math.abs(dx);
      const step = dx * 0.008;
      this.rotationVel = step * 55;
      this.rotationY += step;
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverAt < 65) return;
    this.lastHoverAt = now;
    const hit = this.pickInteractive(e);
    const label = hit?.label ?? null;
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    if (label !== this.lastHoverLabel) {
      this.lastHoverLabel = label;
      this.callbacks.onHoverChange(label);
    }
  };

  private onPointerCancel = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) this.lastPinchDist = null;
    this.dragging = false;
    this.renderer.domElement.style.cursor = 'grab';
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) this.lastPinchDist = null;
    const moved = this.dragMoved;
    this.dragging = false;
    this.renderer.domElement.style.cursor = 'grab';
    if (moved > 6 || this.activePointers.size > 0) return;
    const hit = this.pickInteractive(e);
    if (hit) this.callbacks.onInteract(hit);
  };

  private updateCameraFrustum(): void {
    const width = Math.max(this.container.clientWidth || window.innerWidth, 1);
    const height = Math.max(this.container.clientHeight || window.innerHeight, 1);
    const aspect = width / height;
    const baseHalfH = Math.max(10.5, 11.8 / Math.max(aspect, 0.55));
    const halfH = baseHalfH / Math.max(this.zoom, 0.5);
    this.camera.left = -halfH * aspect;
    this.camera.right = halfH * aspect;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.near = 2;
    this.camera.far = 88;
    this.camera.updateProjectionMatrix();
  }

  private handleResize = (): void => {
    this.gpu.resizeFor(this.container);
    this.updateCameraFrustum();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 6);
        else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private tick = (now: number): void => {
    if (this.isDisposed || !this.isActive) return;
    const dt = Math.min((now - this.lastTimestamp) / 1000, 0.08);
    this.lastTimestamp = now;
    const tSec = now * 0.001;

    if (!this.dragging) {
      if (this.targetRotationY !== null) {
        this.rotationY = THREE.MathUtils.damp(this.rotationY, this.targetRotationY, 7, dt);
        if (Math.abs(this.rotationY - this.targetRotationY) < 0.002) {
          this.rotationY = this.targetRotationY;
          this.targetRotationY = null;
        }
      } else {
        this.rotationY += this.rotationVel * dt;
        this.rotationVel *= Math.exp(-5.5 * dt);
        if (Math.abs(this.rotationVel) < 0.001) this.rotationVel = 0;
      }
    }
    this.pivot.rotation.y = this.rotationY;
    this.labelPivot.rotation.y = this.rotationY;

    if (Math.abs(this.zoom - this.targetZoom) > 0.001) {
      this.zoom = THREE.MathUtils.damp(this.zoom, this.targetZoom, 10, dt);
      this.updateCameraFrustum();
    }

    // Spinners (stars, pinwheels, moon)
    this.refs.spinners.forEach((s) => {
      s.rotation.z += dt * 1.4;
      s.rotation.y += dt * 0.65;
    });

    // Chimney smoke puffs
    this.refs.smokePuffs.forEach((p) => {
      const cycle = (tSec * p.speed + p.phase) % 1;
      p.mesh.position.y = p.baseY + cycle * 1.5;
      p.mesh.scale.setScalar(0.55 + cycle * 0.9);
      (p.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - cycle) * 0.45;
    });

    // Animated garland bulbs
    const blinkTick = Math.floor(tSec * 2.6);
    this.refs.garlandBulbs.forEach((gb, i) => {
      if (this.garlandMode === 'twinkle') {
        const w = 0.5 + 0.5 * Math.sin(tSec * 2.2 + gb.phase);
        gb.mat.color.copy(gb.baseColor);
        gb.mat.emissiveIntensity = 0.35 + 1.3 * w;
      } else if (this.garlandMode === 'blink') {
        const on = (blinkTick + i) % 2 === 0;
        gb.mat.color.copy(gb.baseColor).multiplyScalar(on ? 1 : 0.35);
        gb.mat.emissiveIntensity = on ? 1.55 : 0.05;
      } else if (this.garlandMode === 'steady') {
        gb.mat.color.copy(gb.baseColor);
        gb.mat.emissiveIntensity = 1.25;
      } else {
        gb.mat.color.copy(gb.baseColor).multiplyScalar(0.32);
        gb.mat.emissiveIntensity = 0;
      }
    });

    // Animated animal villagers strolling near their buildings
    this.refs.animals.forEach((a) => {
      const ang = tSec * a.speed + a.phase;
      const nx = a.center.x + Math.cos(ang) * a.radius;
      const nz = a.center.y + Math.sin(ang) * a.radius;
      a.group.position.x = nx;
      a.group.position.z = nz;
      a.group.position.y = Math.abs(Math.sin(tSec * 4.5 + a.phase)) * 0.09;
      a.group.rotation.y = -ang;
    });

    // Orbiting miniature train
    if (this.refs.trainGroup) {
      this.refs.trainGroup.rotation.y -= dt * 0.65;
    }

    // Falling snow particles
    this.stormLevel = Math.max(0, this.stormLevel - dt * 0.16);
    const attr = this.refs.snowMesh.geometry.attributes.position as THREE.BufferAttribute;
    const speedY = 0.8 + this.stormLevel * 3.4;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) - speedY * dt;
      let x = attr.getX(i) + Math.sin(tSec + i) * (0.25 + this.stormLevel * 1.4) * dt;
      if (y < 0.1) y = 11.2;
      if (x > 14) x = -14;
      if (x < -14) x = 14;
      attr.setXYZ(i, x, y, attr.getZ(i));
    }
    attr.needsUpdate = true;

    // Optional fireworks show when unlocked
    if (this.hasAutoFireworks) {
      this.fireworksTimer -= dt;
      if (this.fireworksTimer <= 0) {
        this.fireworksTimer = 4.2 + Math.random() * 2.5;
        this.triggerFireworks();
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.vel.y -= 5.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.life -= dt;
      s.mesh.scale.setScalar(Math.max(0.01, s.life * 0.72));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    this.gpu.render(
      this.scene,
      this.camera,
      this.styleIndex,
      this.bgColorHex,
      tSec,
      0.92,
      this.labelScene,
    );

    if (this.gpu.isSoftwareGl) this.afterDraw(() => this.tick(performance.now()));
    else this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.isDisposed = true;
    this.isActive = false;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();

    this.sparks.forEach((s) => this.scene.remove(s.mesh));
    this.sparks = [];

    const disposeGroup = (grp: THREE.Object3D) => {
      grp.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry && m.geometry !== this.gpu.sparkGeo) m.geometry.dispose();
        const mat = m.material as (THREE.Material & { map?: THREE.Texture | null }) | THREE.Material[] | undefined;
        if (Array.isArray(mat)) {
          mat.forEach((x) => {
            if (!this.gpu.sparkMaterials.includes(x as THREE.MeshBasicMaterial)) x.dispose();
          });
        } else if (mat && !this.gpu.sparkMaterials.includes(mat as THREE.MeshBasicMaterial)) {
          if (mat.map) mat.map.dispose();
          mat.dispose();
        }
      });
    };
    disposeGroup(this.scene);
    disposeGroup(this.labelScene);
  }
}
