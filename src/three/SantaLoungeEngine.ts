import * as THREE from 'three';
import type { GarlandMode, SantaPlayerRecord, TimeOfDay } from '../types/wishlist';
import type { InteractiveTarget } from './buildRoom';
import {
  buildSantaLoungeRoom,
  populateSantaLounge,
  type BuiltSantaLoungeRefs,
} from './buildSantaLounge';
import { getSharedGpu, type SharedGpuCache } from './gpuCache';
import {
  getAutoTimeOfDay,
  getOptimalShadowMapSize,
  isTouchDevice,
  SKY_PALETTES,
  TIME_ORDER,
} from './roomConfig';

export interface SantaLoungeCallbacks {
  onClickSeat: (seatIndex: number) => void;
  onClickPlayer: (playerUid: string) => void;
  onClickDeck: () => void;
  onToggleLamp: (isOn: boolean) => void;
  onHoverChange: (label: string | null) => void;
  onTimeOfDayChange?: (time: TimeOfDay) => void;
  onWebGLContextLost?: () => void;
  onWebGLContextRestored?: () => void;
}

interface FireworkSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

export class SantaLoungeEngine {
  private container: HTMLElement;
  private callbacks: SantaLoungeCallbacks;
  private gpu: SharedGpuCache;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private roomPivot: THREE.Group;
  private refs: BuiltSantaLoungeRefs;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private bgColorHex = '#464d5b';
  private styleIndex = 0;

  private frameId = 0;
  private isDisposed = false;
  private isActive = false;
  private unsubContext: (() => void) | null = null;
  private lastTimestamp = 0;
  private rotationY = 0;
  private rotationVel = 0;
  private targetRotationY: number | null = null;
  private dragging = false;
  private lastPointerX = 0;
  private dragMoved = 0;
  private stormLevel = 0;
  private previewTime: TimeOfDay | null = null;
  private floorLampOn = true;
  private garlandMode: GarlandMode = 'twinkle';
  private zoom = 1.0;
  private targetZoom = 1.0;
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;
  private lastHoverAt = 0;
  private lastHoverLabel: string | null = null;

  private syncKey = '';
  private sparks: FireworkSpark[] = [];
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();

  constructor(container: HTMLElement, callbacks: SantaLoungeCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.gpu = getSharedGpu();
    this.renderer = this.gpu.renderer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#464d5b');
    this.scene.fog = new THREE.Fog('#464d5b', 36, 72);
    this.scene.environment = this.gpu.envTexture;
    this.scene.environmentIntensity = 0.25;

    this.camera = new THREE.OrthographicCamera();
    this.camera.position.set(19.0, 15.6, 19.0);
    this.camera.lookAt(0, 1.55, 0);

    this.hemiLight = new THREE.HemisphereLight('#ffe8cc', '#4c4138', 0.44);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#ffe4be', 0.50);
    this.keyLight.position.set(7.5, 14.5, 9.5);
    this.keyLight.castShadow = !this.gpu.isSoftwareGl;
    const shadowSize = getOptimalShadowMapSize();
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.radius = isTouchDevice() ? 2.0 : 3.5;
    this.keyLight.shadow.camera.left = -8.5;
    this.keyLight.shadow.camera.right = 8.5;
    this.keyLight.shadow.camera.top = 8.5;
    this.keyLight.shadow.camera.bottom = -8.5;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 36;
    this.keyLight.shadow.bias = -0.0008;
    this.keyLight.shadow.normalBias = 0.045;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight('#e8d9c8', 0.20);
    this.fillLight.position.set(-10, 8.5, 9);
    this.scene.add(this.fillLight);

    const rimLight = new THREE.DirectionalLight('#b7cef2', 0.18);
    rimLight.position.set(-10, 9, -11);
    this.scene.add(rimLight);

    this.roomPivot = new THREE.Group();
    this.scene.add(this.roomPivot);

    this.refs = buildSantaLoungeRoom(this.gpu.textures);
    this.roomPivot.add(this.refs.root);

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

  public setStyleIndex(index: number): void {
    this.styleIndex = Math.max(0, Math.min(3, Math.round(index)));
  }

  public setGarlandMode(mode: GarlandMode): void {
    this.garlandMode = mode;
  }

  public triggerBlizzard(): void {
    this.stormLevel = 1.0;
  }

  public cycleTimeOfDay(): TimeOfDay {
    const current = this.previewTime ?? getAutoTimeOfDay();
    const next = TIME_ORDER[(TIME_ORDER.indexOf(current) + 1) % TIME_ORDER.length];
    this.previewTime = next;
    this.applyLighting(next);
    this.callbacks.onTimeOfDayChange?.(next);
    return next;
  }

  public rotateByStep(deltaRadians: number): void {
    this.targetRotationY = this.rotationY + deltaRadians;
    this.rotationVel = 0;
  }

  public triggerFireworks(): void {
    const count = isTouchDevice() ? 30 : 64;
    const pool = this.gpu.sparkMaterials;
    for (let i = 0; i < count; i++) {
      const mat = pool[i % pool.length];
      const mesh = new THREE.Mesh(this.gpu.sparkGeo, mat);
      mesh.position.set(0, 3.2, 0);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6.5,
          2.0 + Math.random() * 4.2,
          (Math.random() - 0.5) * 6.5,
        ),
        life: 1.3 + Math.random() * 0.7,
      });
    }
  }

  public syncPlayers(
    players: SantaPlayerRecord[],
    currentUid: string | null,
    gameStarted: boolean,
  ): void {
    const nextKey = JSON.stringify([
      currentUid,
      gameStarted,
      players.map((p) => [p.uid, p.displayName, p.seatIndex, p.shirtColor, p.hatColor]),
    ]);
    if (nextKey === this.syncKey) return;
    this.syncKey = nextKey;
    populateSantaLounge(this.refs, players, currentUid, gameStarted);
  }

  private applyLighting(part: TimeOfDay): void {
    const p = SKY_PALETTES[part];
    this.bgColorHex = p.background;
    this.scene.background = new THREE.Color(p.background);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(p.background);
    }
    this.keyLight.color.set(p.keyColor);
    this.keyLight.intensity = p.keyIntensity;
    this.fillLight.intensity = p.fillIntensity;
    this.hemiLight.color.set(p.hemiSky);
    this.hemiLight.groundColor.set(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    if (this.refs.skyMesh) {
      const m = this.refs.skyMesh.material as THREE.MeshStandardMaterial;
      m.color.set(p.sky);
      m.emissive.set(p.sky);
    }
    if (this.refs.orbMesh) {
      const m = this.refs.orbMesh.material as THREE.MeshStandardMaterial;
      m.color.set(p.orb);
      m.emissive.set(p.orb);
    }
  }

  private toggleFloorLamp(): boolean {
    this.floorLampOn = !this.floorLampOn;
    if (this.refs.floorLampLight) {
      this.refs.floorLampLight.intensity = this.floorLampOn ? 8.2 : 0;
    }
    if (this.refs.floorLampShade) {
      const mat = this.refs.floorLampShade.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = this.floorLampOn ? 0.85 : 0.02;
    }
    if (this.refs.floorLampBulb) {
      const mat = this.refs.floorLampBulb.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = this.floorLampOn ? 1.5 : 0.05;
    }
    return this.floorLampOn;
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

  private updateNdc(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this._ndc.y = -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
  }

  private pickInteractive(event: PointerEvent): InteractiveTarget | null {
    this.updateNdc(event);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(this.refs.root.children, true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      let visible = true;
      let found: InteractiveTarget | null = null;
      while (cur) {
        if (!cur.visible) visible = false;
        if (!found && cur.userData.interactive) {
          found = cur.userData.interactive as InteractiveTarget;
        }
        cur = cur.parent;
      }
      if (visible) return found;
    }
    return null;
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * factor, 0.72, 2.75);
  };

  private getPinchDistance(): number | null {
    if (this.activePointers.size < 2) return null;
    const pts = Array.from(this.activePointers.values());
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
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
        const scale = dist / this.lastPinchDist;
        this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * scale, 0.72, 2.75);
        this.dragMoved = 99;
      }
      this.lastPinchDist = dist;
      return;
    }

    if (this.dragging) {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.dragMoved += Math.abs(dx);
      const step = dx * 0.0085;
      this.rotationVel = step * 55;
      this.rotationY += step;
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverAt < 55) return;
    this.lastHoverAt = now;

    const target = this.pickInteractive(e);
    const label = target?.label ?? null;
    this.renderer.domElement.style.cursor = target ? 'pointer' : 'grab';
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

    const target = this.pickInteractive(e);
    if (!target) return;
    if (target.kind === 'window') {
      this.cycleTimeOfDay();
    } else if (target.kind === 'lamp') {
      const isOn = this.toggleFloorLamp();
      this.callbacks.onToggleLamp(isOn);
    } else if (target.kind === 'desk') {
      this.callbacks.onClickDeck();
    } else if (target.kind === 'gift' && target.wishId) {
      const idx = Number.parseInt(target.wishId, 10);
      if (Number.isInteger(idx)) this.callbacks.onClickSeat(idx);
    } else if (target.kind === 'wish' && target.wishId) {
      this.callbacks.onClickPlayer(target.wishId);
    }
  };

  private updateCameraFrustum(): void {
    const width = Math.max(this.container.clientWidth || window.innerWidth, 1);
    const height = Math.max(this.container.clientHeight || window.innerHeight, 1);
    const aspect = width / height;
    const baseHalfH = Math.max(6.8, 7.2 / Math.max(aspect, 0.55));
    const halfH = baseHalfH / Math.max(this.zoom, 0.5);
    this.camera.left = -halfH * aspect;
    this.camera.right = halfH * aspect;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.near = 6;
    this.camera.far = 64;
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
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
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
    this.roomPivot.rotation.y = this.rotationY;

    // Smooth camera zoom damping
    if (Math.abs(this.zoom - this.targetZoom) > 0.001) {
      this.zoom = THREE.MathUtils.damp(this.zoom, this.targetZoom, 10, dt);
      this.updateCameraFrustum();
    }

    // Auto-hide front walls relative to camera at (+x, +z)
    this.refs.walls.forEach((wall, idx) => {
      const angle = (idx * Math.PI) / 2 + this.rotationY;
      wall.visible = Math.sin(angle) + Math.cos(angle) > -0.05;
    });

    // Subtle candle flicker on the coffee table
    if (this.refs.candleLight) {
      this.refs.candleLight.intensity = 3.2 + Math.sin(tSec * 7.5) * 0.25 + Math.cos(tSec * 12.1) * 0.14;
    }

    // Subtle bobbing on empty seat rings & gentle card deck hover
    this.refs.seatsGroup.children.forEach((child, idx) => {
      const mesh = child as THREE.Mesh;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.28 + 0.18 * Math.sin(tSec * 2.2 + idx * 0.7);
    });

    // Ceiling garland bulbs obeying garlandMode
    const blinkTick = Math.floor(tSec * 2.6);
    for (let i = 0; i < this.refs.garlandBulbs.length; i++) {
      const gb = this.refs.garlandBulbs[i];
      const mat = gb.mesh.material as THREE.MeshStandardMaterial;
      if (this.garlandMode === 'twinkle') {
        const wave = 0.5 + 0.5 * Math.sin(tSec * 2.1 + gb.phase);
        mat.color.copy(gb.baseColor);
        mat.emissiveIntensity = 0.25 + 1.45 * wave;
      } else if (this.garlandMode === 'blink') {
        const on = (blinkTick + i) % 2 === 0;
        mat.color.copy(gb.baseColor).multiplyScalar(on ? 1.0 : 0.38);
        mat.emissiveIntensity = on ? 1.65 : 0.04;
      } else if (this.garlandMode === 'steady') {
        mat.color.copy(gb.baseColor);
        mat.emissiveIntensity = 1.35;
      } else {
        mat.color.copy(gb.baseColor).multiplyScalar(0.32);
        mat.emissiveIntensity = 0;
      }
    }

    // Window snow & blizzard
    this.stormLevel = Math.max(0, this.stormLevel - dt * 0.16);
    const activeFlakes = 22 + Math.floor(this.stormLevel * 43);
    this.refs.snowflakes.forEach((flake, i) => {
      flake.visible = i < activeFlakes;
      if (!flake.visible) return;
      const baseSpeed = (flake.userData.speed as number) || 0.005;
      flake.position.y -= (baseSpeed + this.stormLevel * 0.025) * (dt * 60);
      flake.position.x += Math.sin(tSec * 1.8 + i) * (0.002 + this.stormLevel * 0.012);
      if (flake.position.y < 1.82) flake.position.y = 3.68;
      if (flake.position.x < -1.25) flake.position.x = 1.25;
      if (flake.position.x > 1.25) flake.position.x = -1.25;
    });

    // Fireworks update
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.vel.y -= 5.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.life -= dt;
      s.mesh.scale.setScalar(Math.max(0.01, s.life * 0.7));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    this.gpu.render(this.scene, this.camera, this.styleIndex, this.bgColorHex, tSec, 0.86);

    if (this.gpu.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.isDisposed = true;
    this.isActive = false;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();

    this.sparks.forEach((s) => this.scene.remove(s.mesh));
    this.sparks = [];

    this.scene.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.geometry && m.geometry !== this.gpu.sparkGeo) m.geometry.dispose();
      const mat = m.material as (THREE.Material & { map?: THREE.Texture | null; bumpMap?: THREE.Texture | null }) | THREE.Material[] | undefined;
      if (Array.isArray(mat)) {
        mat.forEach((x) => {
          if (!this.gpu.sparkMaterials.includes(x as THREE.MeshBasicMaterial)) x.dispose();
        });
      } else if (mat && !this.gpu.sparkMaterials.includes(mat as THREE.MeshBasicMaterial)) {
        if (mat.map && !this.gpu.isSharedTexture(mat.map)) mat.map.dispose();
        if (mat.bumpMap && !this.gpu.isSharedTexture(mat.bumpMap)) mat.bumpMap.dispose();
        mat.dispose();
      }
    });
  }
}
