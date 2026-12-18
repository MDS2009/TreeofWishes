import * as THREE from 'three';
import type { EnrichedWish, GarlandMode, TimeOfDay } from '../types/wishlist';
import {
  buildProceduralRoom,
  populateOrnamentsAndGifts,
  tryLoadBlenderRoom,
  type BuiltRoomRefs,
  type InteractiveTarget,
} from './buildRoom';
import { getSharedGpu, type SharedGpuCache } from './gpuCache';
import {
  getAutoTimeOfDay,
  getOptimalShadowMapSize,
  isTouchDevice,
  ROOM_MODEL_CONFIG,
  SKY_PALETTES,
  TIME_ORDER,
} from './roomConfig';

export interface RoomEngineCallbacks {
  onInteract: (target: InteractiveTarget) => void;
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

export class WishRoomEngine {
  private container: HTMLElement;
  private callbacks: RoomEngineCallbacks;
  private gpu: SharedGpuCache;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private roomPivot: THREE.Group;
  private refs: BuiltRoomRefs | null = null;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private bgColorHex = '#4a505c';
  private styleIndex = 0;

  // Animation & interaction state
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
  private santaPeekTimer = 0;
  private sleighTimer = 0;
  private lastHoverAt = 0;
  private lastHoverLabel: string | null = null;

  // Dynamic data cache
  private wishesKey = '';
  private latestWishes: EnrichedWish[] = [];
  private latestUid: string | null = null;
  private latestRevealed = false;

  // Fireworks pool
  private sparks: FireworkSpark[] = [];

  // Reusable math objects (zero GC in loop)
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();
  private readonly _tempObj = new THREE.Object3D();
  private readonly _tempColor = new THREE.Color();

  constructor(container: HTMLElement, callbacks: RoomEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.gpu = getSharedGpu();
    this.renderer = this.gpu.renderer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#4a505c');
    this.scene.fog = new THREE.Fog('#4a505c', 36, 72);
    this.scene.environment = this.gpu.envTexture;
    this.scene.environmentIntensity = 0.25;

    this.camera = new THREE.OrthographicCamera();
    this.camera.position.set(19.5, 15.8, 19.5);
    this.camera.lookAt(0, 1.85, 0);

    // Warm cozy dimmed lighting rig so the floor lamp, desk lamp & garlands stand out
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

    this.initRoom();
    this.applyLighting(getAutoTimeOfDay());
    this.setActive(true);
  }

  private async initRoom(): Promise<void> {
    let built: BuiltRoomRefs;
    if (ROOM_MODEL_CONFIG.useCustomGlb) {
      try {
        built = await tryLoadBlenderRoom(ROOM_MODEL_CONFIG.glbUrl, this.gpu.textures);
      } catch (err) {
        console.warn('Не удалось загрузить Blender-модель, используется встроенная сцена:', err);
        built = buildProceduralRoom(this.gpu.textures);
      }
    } else {
      built = buildProceduralRoom(this.gpu.textures);
    }
    if (this.isDisposed) return;
    this.refs = built;
    this.roomPivot.add(built.root);
    this.syncWishes(this.latestWishes, this.latestUid, this.latestRevealed, true);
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

  public triggerSantaPeek(): void {
    this.santaPeekTimer = 4.2;
  }

  public triggerSleighFlyby(): void {
    this.sleighTimer = 4.8;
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

  public resetView(): void {
    this.targetRotationY = 0;
    this.rotationVel = 0;
  }

  public triggerFireworks(): void {
    const count = isTouchDevice() ? 32 : 68;
    const pool = this.gpu.sparkMaterials;
    for (let i = 0; i < count; i++) {
      const mat = pool[i % pool.length];
      const mesh = new THREE.Mesh(this.gpu.sparkGeo, mat);
      mesh.position.set(-0.35, 4.95, -0.55);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6.5,
          2.2 + Math.random() * 4.5,
          (Math.random() - 0.5) * 6.5,
        ),
        life: 1.4 + Math.random() * 0.7,
      });
    }
  }

  public syncWishes(
    wishes: EnrichedWish[],
    currentUid: string | null,
    revealed: boolean,
    force = false,
  ): void {
    this.latestWishes = wishes;
    this.latestUid = currentUid;
    this.latestRevealed = revealed;
    if (!this.refs) return;

    const nextKey = JSON.stringify([
      currentUid,
      revealed,
      wishes.map((w) => [w.id, w.ownerName, w.isClaimed, w.colorIndex]),
    ]);
    if (!force && nextKey === this.wishesKey) return;
    this.wishesKey = nextKey;

    populateOrnamentsAndGifts(this.refs, wishes, currentUid, revealed);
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

    if (this.refs?.skyMesh) {
      const m = this.refs.skyMesh.material as THREE.MeshStandardMaterial;
      m.color.set(p.sky);
      m.emissive.set(p.sky);
    }
    if (this.refs?.orbMesh) {
      const m = this.refs.orbMesh.material as THREE.MeshStandardMaterial;
      m.color.set(p.orb);
      m.emissive.set(p.orb);
    }
  }

  public toggleFloorLamp(): boolean {
    this.floorLampOn = !this.floorLampOn;
    if (this.refs?.floorLampLight) {
      this.refs.floorLampLight.intensity = this.floorLampOn ? 8.2 : 0;
    }
    if (this.refs?.floorLampShade) {
      const mat = this.refs.floorLampShade.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = this.floorLampOn ? 0.85 : 0.02;
    }
    if (this.refs?.floorLampBulb) {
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
    if (!this.refs) return null;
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
      this.callbacks.onInteract({
        ...target,
        label: isOn ? 'Торшер включён' : 'Торшер выключен',
      });
      return;
    }
    this.callbacks.onInteract(target);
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

    // Smooth rotation with momentum damping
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

    // Update room animations
    if (this.refs) {
      // Auto-hide front walls relative to camera at (+x, +z)
      this.refs.walls.forEach((wall, idx) => {
        const angle = (idx * Math.PI) / 2 + this.rotationY;
        wall.visible = Math.sin(angle) + Math.cos(angle) > -0.05;
      });

      // Gentle tree star rotation
      if (this.refs.starGroup) {
        this.refs.starGroup.rotation.y += dt * 0.85;
      }

      // Soft pulsing emissive cue on the Santa Letter paper
      if (this.refs.deskHighlight) {
        const mat = this.refs.deskHighlight.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.12 + 0.09 * Math.sin(tSec * 2.1);
      }

      // Tree fairy lights via InstancedMesh obeying garlandMode
      if (this.refs.fairyLightsMesh) {
        const data = this.refs.fairyLightData;
        const fairyMat = this.refs.fairyLightsMesh.material as THREE.MeshStandardMaterial;
        fairyMat.emissiveIntensity =
          this.garlandMode === 'off' ? 0 : this.garlandMode === 'steady' ? 1.1 : 1.05;

        for (let i = 0; i < data.length; i++) {
          const d = data[i];
          let pulse = 1.0;
          let colorScale = 1.0;
          if (this.garlandMode === 'twinkle') {
            pulse = 0.72 + 0.42 * Math.sin(tSec * 2.2 + i * 0.75);
            colorScale = 0.75 + 0.45 * pulse;
          } else if (this.garlandMode === 'blink') {
            const on = (Math.floor(tSec * 2.6) + i) % 2 === 0;
            pulse = on ? 1.14 : 0.78;
            colorScale = on ? 1.35 : 0.16;
          } else if (this.garlandMode === 'steady') {
            pulse = 1.0;
            colorScale = 1.15;
          } else {
            pulse = 0.75;
            colorScale = 0.18;
          }
          this._tempObj.position.set(Math.cos(d.angle) * d.r, d.y, Math.sin(d.angle) * d.r);
          this._tempObj.scale.setScalar(pulse);
          this._tempObj.updateMatrix();
          this.refs.fairyLightsMesh.setMatrixAt(i, this._tempObj.matrix);
          this._tempColor.copy(d.color).multiplyScalar(colorScale);
          this.refs.fairyLightsMesh.setColorAt(i, this._tempColor);
        }
        this.refs.fairyLightsMesh.instanceMatrix.needsUpdate = true;
        if (this.refs.fairyLightsMesh.instanceColor) {
          this.refs.fairyLightsMesh.instanceColor.needsUpdate = true;
        }
      }

      // Multicolor ceiling garland bulbs obeying garlandMode
      if (this.refs.garlandBulbs.length > 0) {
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
      }

      // Window snowflakes & blizzard boost
      this.stormLevel = Math.max(0, this.stormLevel - dt * 0.16);
      const activeFlakes = 22 + Math.floor(this.stormLevel * 43);
      this.refs.snowflakes.forEach((flake, i) => {
        flake.visible = i < activeFlakes;
        if (!flake.visible) return;
        const baseSpeed = (flake.userData.speed as number) || 0.005;
        flake.position.y -= (baseSpeed + this.stormLevel * 0.025) * (dt * 60);
        flake.position.x += Math.sin(tSec * 1.8 + i) * (0.002 + this.stormLevel * 0.012);
        if (flake.position.y < 1.54) flake.position.y = 3.56;
        if (flake.position.x < 0.46) flake.position.x = 2.82;
        if (flake.position.x > 2.82) flake.position.x = 0.46;
      });

      // Door opens & Дед Мороз peeks out waving when a new wish ornament is hung!
      if (this.santaPeekTimer > 0) {
        this.santaPeekTimer = Math.max(0, this.santaPeekTimer - dt);
        const total = 4.2;
        const elapsed = total - this.santaPeekTimer;
        let openFactor = 1;
        if (elapsed < 0.55) openFactor = elapsed / 0.55;
        else if (this.santaPeekTimer < 0.65) openFactor = this.santaPeekTimer / 0.65;
        const eased = openFactor * openFactor * (3 - 2 * openFactor);
        if (this.refs.doorPivot) {
          this.refs.doorPivot.rotation.y = -eased * 1.05;
        }
        if (this.refs.santaPeeker) {
          this.refs.santaPeeker.visible = eased > 0.08;
          this.refs.santaPeeker.position.z = -4.94 + eased * 0.28;
        }
        if (this.refs.santaWaveArm) {
          this.refs.santaWaveArm.rotation.z = Math.sin(tSec * 9.5) * 0.35;
        }
      } else {
        if (this.refs.doorPivot && Math.abs(this.refs.doorPivot.rotation.y) > 0.001) {
          this.refs.doorPivot.rotation.y = 0;
        }
        if (this.refs.santaPeeker && this.refs.santaPeeker.visible) {
          this.refs.santaPeeker.visible = false;
        }
      }

      // Santa's sleigh with reindeer flying across the window when a wish is claimed!
      if (this.sleighTimer > 0 && this.refs.sleighGroup) {
        this.sleighTimer = Math.max(0, this.sleighTimer - dt);
        const progress = 1 - this.sleighTimer / 4.8;
        const sx = 0.05 + progress * 3.2;
        this.refs.sleighGroup.position.x = sx;
        this.refs.sleighGroup.position.y = 2.86 + Math.sin(progress * Math.PI * 3) * 0.14;
        // Show sleigh only while passing inside the window opening
        this.refs.sleighGroup.visible = sx > 0.42 && sx < 2.88;
      } else if (this.refs.sleighGroup && this.refs.sleighGroup.visible) {
        this.refs.sleighGroup.visible = false;
      }
    }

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

    // Render pass via shared GPU cache (zero shader recompilation across tab switches)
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
