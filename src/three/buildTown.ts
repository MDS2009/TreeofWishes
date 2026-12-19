import * as THREE from 'three';
import {
  getBuildingLevel,
  isBuildingUnlocked,
  TOWN_BUILDINGS,
} from '../lib/townCatalog';
import { getOptimalSnowCount, isSmallMobile, isTouchDevice } from './roomConfig';
import type {
  TownBuildingId,
  TownBuildingMeta,
  TownProfileRecord,
  TownStateRecord,
} from '../types/town';

export interface TownInteractiveTarget {
  kind: 'building' | 'cottage';
  id: string;
  label: string;
}

export interface AnimatedBulbRef {
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  phase: number;
}

export interface AnimatedAnimalRef {
  group: THREE.Group;
  center: THREE.Vector2;
  radius: number;
  speed: number;
  phase: number;
}

export interface BuiltTownRefs {
  root: THREE.Group;
  buildingsGroup: THREE.Group;
  cottagesGroup: THREE.Group;
  labelsGroup: THREE.Group;
  decorGroup: THREE.Group;
  animalsGroup: THREE.Group;
  snowMesh: THREE.Points;
  garlandBulbs: AnimatedBulbRef[];
  animals: AnimatedAnimalRef[];
  trainGroup: THREE.Group | null;
  spinners: THREE.Object3D[];
  smokePuffs: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; speed: number }>;
  disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>;
}

const GARLAND_COLORS = ['#ff5f6d', '#ffd452', '#52e09d', '#62b8ff', '#d180ff'];

function setInteractive(obj: THREE.Object3D, target: TownInteractiveTarget): void {
  obj.userData.interactive = target;
  obj.traverse((c) => {
    c.userData.interactive = target;
  });
}

function addShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = cast;
      c.receiveShadow = receive;
    }
  });
}

function makeBadgeSprite(
  text: string,
  subText?: string,
  accent = '#ffd76a',
  widthScale = 4.9,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const hasSub = Boolean(subText);

    ctx.font = '800 48px Nunito, sans-serif';
    const titleW = ctx.measureText(text).width;
    let subW = 0;
    if (subText) {
      ctx.font = '800 32px Nunito, sans-serif';
      subW = ctx.measureText(subText).width;
    }

    const boxW = Math.min(616, Math.max(titleW, subW) + 64);
    const boxH = hasSub ? 124 : 88;
    const x = (canvas.width - boxW) / 2;
    const y = (canvas.height - boxH) / 2;
    const r = 24;

    ctx.fillStyle = 'rgba(18, 24, 36, 0.92)';
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + boxW - r, y);
    ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + r);
    ctx.lineTo(x + boxW, y + boxH - r);
    ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - r, y + boxH);
    ctx.lineTo(x + r, y + boxH);
    ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 4;

    if (subText) {
      ctx.font = '800 48px Nunito, sans-serif';
      ctx.fillStyle = '#fff9ed';
      ctx.fillText(text, canvas.width / 2, canvas.height / 2 - 20, 560);

      ctx.font = '800 32px Nunito, sans-serif';
      ctx.fillStyle = accent;
      ctx.fillText(subText, canvas.width / 2, canvas.height / 2 + 30, 560);
    } else {
      ctx.font = '800 48px Nunito, sans-serif';
      ctx.fillStyle = '#fff9ed';
      ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2, 560);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  const heightScale = widthScale * (canvas.height / canvas.width);
  sprite.scale.set(widthScale, heightScale, 1);
  sprite.renderOrder = 10;
  return sprite;
}

function getBadgeScale(kind: 'factory' | 'building' | 'cottage'): number {
  const phone = isSmallMobile();
  const touch = isTouchDevice();
  if (kind === 'factory') return phone ? 7.4 : touch ? 6.3 : 5.6;
  if (kind === 'building') return phone ? 6.8 : touch ? 5.8 : 5.1;
  return phone ? 5.9 : touch ? 5.0 : 4.5;
}

function addFestiveString(
  parent: THREE.Group,
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  sag: number,
  bulbCount: number,
  bulbsOut: AnimatedBulbRef[],
): void {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const p = new THREE.Vector3().lerpVectors(pA, pB, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 14, 0.02, 5, false),
    new THREE.MeshStandardMaterial({ color: '#1b2620', roughness: 0.9 }),
  );
  parent.add(wire);

  const bulbGeo = new THREE.SphereGeometry(0.068, 8, 6);
  for (let i = 1; i < bulbCount; i++) {
    const t = i / bulbCount;
    const pos = curve.getPoint(t);
    const hex = GARLAND_COLORS[i % GARLAND_COLORS.length];
    const baseColor = new THREE.Color(hex);
    const mat = new THREE.MeshStandardMaterial({
      color: baseColor.clone(),
      emissive: baseColor.clone(),
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.copy(pos);
    bulb.position.y -= 0.04;
    parent.add(bulb);
    bulbsOut.push({ mat, baseColor, phase: i * 0.72 + pA.x * 0.4 });
  }
}

function buildSmokePuffs(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  out: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; speed: number }>,
): void {
  const geo = new THREE.SphereGeometry(0.16, 8, 6);
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: '#f2f5fc',
      transparent: true,
      opacity: 0.52,
      roughness: 1,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y + i * 0.25, z);
    parent.add(m);
    out.push({ mesh: m, baseY: y, phase: i * 0.25, speed: 0.35 + i * 0.04 });
  }
}

function buildWindowPane(w: number, h: number, lit: boolean): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#4f3524', roughness: 0.8 });
  const paneMat = lit
    ? new THREE.MeshStandardMaterial({
        color: '#ffe8a8',
        emissive: new THREE.Color('#ffbd54'),
        emissiveIntensity: 1.1,
        roughness: 0.3,
      })
    : new THREE.MeshStandardMaterial({ color: '#3b4a5e', roughness: 0.65 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.06), frameMat);
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), paneMat);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.095), frameMat);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.095), frameMat);
  g.add(frame, pane, crossV, crossH);
  return g;
}

function buildCuteAnimal(kind: TownBuildingMeta['animalKind']): THREE.Group {
  const g = new THREE.Group();
  const palette: Record<TownBuildingMeta['animalKind'], { body: string; accent: string }> = {
    santa: { body: '#c93848', accent: '#f5efe6' },
    bear: { body: '#805136', accent: '#d9b589' },
    fox: { body: '#d96c2b', accent: '#fff4e6' },
    bunny: { body: '#e6e2dc', accent: '#f2b8c6' },
    owl: { body: '#6e5a4f', accent: '#d9c5a3' },
    deer: { body: '#9c6c46', accent: '#e6ccb0' },
  };
  const pal = palette[kind];
  const bodyMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.85 });
  const accMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.88 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1a1c24', roughness: 0.3 });

  // Body
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 10), bodyMat);
  body.position.y = 0.26;
  g.add(body);

  // Scarf
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.036, 6, 14),
    new THREE.MeshStandardMaterial({ color: kind === 'santa' ? '#ffd452' : '#d94557', roughness: 0.8 }),
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.44;
  g.add(scarf);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), kind === 'santa' ? new THREE.MeshStandardMaterial({ color: '#f2ccb0', roughness: 0.72 }) : bodyMat);
  head.position.y = 0.58;
  g.add(head);

  // Eyes
  [-0.06, 0.06].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), eyeMat);
    eye.position.set(ex, 0.6, 0.16);
    g.add(eye);
  });

  // Species-specific silhouette accents
  if (kind === 'santa') {
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 10), accMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, 0.48, 0.1);
    g.add(beard);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 10), bodyMat);
    hat.position.set(0, 0.8, -0.02);
    g.add(hat);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), accMat);
    pom.position.set(0, 0.93, -0.02);
    g.add(pom);
  } else if (kind === 'bunny') {
    [-0.07, 0.07].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.26, 8), bodyMat);
      ear.position.set(ex, 0.82, 0);
      ear.rotation.z = ex < 0 ? 0.16 : -0.16;
      g.add(ear);
    });
  } else if (kind === 'bear' || kind === 'owl') {
    [-0.12, 0.12].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), bodyMat);
      ear.position.set(ex, 0.72, 0);
      g.add(ear);
    });
  } else if (kind === 'fox') {
    [-0.11, 0.11].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), bodyMat);
      ear.position.set(ex, 0.74, 0);
      g.add(ear);
    });
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bodyMat);
    tail.scale.set(0.75, 0.75, 1.5);
    tail.position.set(0, 0.22, -0.2);
    g.add(tail);
  } else if (kind === 'deer') {
    const antlerMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.8 });
    [-0.09, 0.09].forEach((ex) => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.22, 6), antlerMat);
      ant.position.set(ex, 0.79, 0);
      ant.rotation.z = ex < 0 ? 0.35 : -0.35;
      g.add(ant);
    });
    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#e03535', emissive: new THREE.Color('#c92424'), emissiveIntensity: 0.55 }),
    );
    nose.position.set(0, 0.56, 0.18);
    g.add(nose);
  }

  addShadows(g, true, false);
  return g;
}

function buildTownBuilding(
  meta: TownBuildingMeta,
  level: number,
  unlocked: boolean,
  bulbsOut: AnimatedBulbRef[],
  spinnersOut: THREE.Object3D[],
  smokeOut: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; speed: number }>,
): { group: THREE.Group; label: THREE.Sprite; labelY: number; interactive: TownInteractiveTarget } {
  const g = new THREE.Group();
  const isLit = level >= 1;

  // Snow-dusted stone foundation
  const baseW = meta.id === 'factory' ? 4.4 : 2.9;
  const baseD = meta.id === 'factory' ? 3.1 : 2.5;
  const stoneMat = new THREE.MeshStandardMaterial({
    color: level === 0 ? '#788191' : '#8f887d',
    roughness: 0.9,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(baseW + 0.3, 0.26, baseD + 0.3), stoneMat);
  base.position.y = 0.13;
  g.add(base);

  const wallColorMap: Record<TownBuildingId, string> = {
    factory: level === 0 ? '#696268' : '#a83c48',
    bakery: level === 0 ? '#73685d' : '#c9884e',
    post: level === 0 ? '#6b7078' : '#416991',
    workshop: level === 0 ? '#706b65' : '#357d5e',
    observatory: level === 0 ? '#626875' : '#5b5682',
    stable: level === 0 ? '#695f56' : '#824f34',
  };
  const roofColorMap: Record<TownBuildingId, string> = {
    factory: level === 0 ? '#505663' : '#244f3c',
    bakery: level === 0 ? '#585c66' : '#7d3a2c',
    post: level === 0 ? '#4e5563' : '#9c363e',
    workshop: level === 0 ? '#525761' : '#c44d39',
    observatory: level === 0 ? '#4e5361' : '#2f456e',
    stable: level === 0 ? '#525661' : '#295742',
  };

  const wallMat = new THREE.MeshStandardMaterial({ color: wallColorMap[meta.id], roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColorMap[meta.id], roughness: 0.78 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#eef4fc', roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#f2e8d5', roughness: 0.76 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#f0c44d', roughness: 0.3, metalness: 0.82 });

  const bodyH = meta.id === 'factory' ? 2.1 : meta.id === 'observatory' ? 2.3 : 1.75;
  const body =
    meta.id === 'observatory'
      ? new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.32, bodyH, 12), wallMat)
      : new THREE.Mesh(new THREE.BoxGeometry(baseW - 0.15, bodyH, baseD - 0.15), wallMat);
  body.position.y = 0.26 + bodyH / 2;
  g.add(body);

  // Roof shape
  if (meta.id === 'observatory') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      roofMat,
    );
    dome.position.y = 0.26 + bodyH;
    g.add(dome);
    if (level >= 2) {
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.2, 10), goldMat);
      scope.position.set(0.55, 0.26 + bodyH + 0.55, 0.55);
      scope.rotation.set(0.5, 0, -0.75);
      g.add(scope);
    }
    if (level >= 3) {
      const moon = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.08, 8, 16, Math.PI * 1.4),
        new THREE.MeshStandardMaterial({
          color: '#ffe57f',
          emissive: new THREE.Color('#ffbf3f'),
          emissiveIntensity: 1.0,
          metalness: 0.7,
          roughness: 0.25,
        }),
      );
      moon.position.set(0, 0.26 + bodyH + 1.55, 0);
      moon.rotation.z = 0.5;
      g.add(moon);
      spinnersOut.push(moon);
    }
  } else {
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(baseW, baseD) * 0.68, meta.id === 'factory' ? 1.55 : 1.35, 4),
      roofMat,
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.26 + bodyH + (meta.id === 'factory' ? 0.75 : 0.65);
    g.add(roof);

    // Snow cap rim
    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(baseW, baseD) * 0.71, 0.34, 4),
      snowMat,
    );
    snowCap.rotation.y = Math.PI / 4;
    snowCap.position.y = 0.26 + bodyH + 0.16;
    g.add(snowCap);
  }

  // Front Door
  const doorMat = new THREE.MeshStandardMaterial({
    color: level === 0 ? '#4d4138' : '#633722',
    roughness: 0.8,
  });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.08, 0.1), doorMat);
  door.position.set(0, 0.8, baseD / 2 - 0.06);
  g.add(door);

  if (level >= 1) {
    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.045, 6, 14),
      new THREE.MeshStandardMaterial({ color: '#1f6f45', roughness: 0.85 }),
    );
    wreath.position.set(0, 1.06, baseD / 2 + 0.03);
    g.add(wreath);
  }

  // Front windows
  const winPositions =
    meta.id === 'factory'
      ? [-1.25, 1.25]
      : meta.id === 'observatory'
        ? [-0.58, 0.58]
        : [-0.88, 0.88];
  winPositions.forEach((wx) => {
    const win = buildWindowPane(0.56, 0.56, isLit);
    win.position.set(wx, 1.32, meta.id === 'observatory' ? 1.12 : baseD / 2 - 0.04);
    g.add(win);
  });

  // Factory special upgrades
  if (meta.id === 'factory') {
    if (level >= 1) {
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.8, 10), trimMat);
      chimney.position.set(1.45, 2.9, -0.5);
      g.add(chimney);
      buildSmokePuffs(g, 1.45, 3.9, -0.5, smokeOut);
    }
    if (level >= 2) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 1.1), wallMat);
      tower.position.set(-1.35, 3.0, -0.2);
      g.add(tower);
      const clock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.1, 16),
        new THREE.MeshStandardMaterial({
          color: '#fff6db',
          emissive: new THREE.Color('#ffd87a'),
          emissiveIntensity: 0.45,
        }),
      );
      clock.rotation.x = Math.PI / 2;
      clock.position.set(-1.35, 3.25, 0.37);
      g.add(clock);
    }
    if (level >= 3) {
      const bow = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), goldMat);
      bow.position.set(0, 4.15, 0);
      g.add(bow);
      spinnersOut.push(bow);
    }
  }

  // Bakery chimney + striped awning
  if (meta.id === 'bakery' && level >= 1) {
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.1, 8), trimMat);
    ch.position.set(-0.75, 2.65, -0.4);
    g.add(ch);
    buildSmokePuffs(g, -0.75, 3.3, -0.4, smokeOut);
    if (level >= 2) {
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.14, 0.65),
        new THREE.MeshStandardMaterial({ color: '#d44252', roughness: 0.8 }),
      );
      awning.position.set(0, 1.55, baseD / 2 + 0.22);
      awning.rotation.x = 0.28;
      g.add(awning);
    }
  }

  // Post Office red mailbox & beacon
  if (meta.id === 'post' && level >= 1) {
    const mailbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.68, 0.32),
      new THREE.MeshStandardMaterial({ color: '#c93848', roughness: 0.5 }),
    );
    mailbox.position.set(1.0, 0.6, baseD / 2 + 0.35);
    g.add(mailbox);
    if (level >= 3) {
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), goldMat);
      bell.position.set(0, 3.65, 0);
      g.add(bell);
    }
  }

  // Workshop spinning pinwheel star
  if (meta.id === 'workshop' && level >= 2) {
    const wheel = new THREE.Group();
    wheel.position.set(0, 2.15, baseD / 2 + 0.16);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.68, 0.06),
        i % 2 === 0 ? goldMat : new THREE.MeshStandardMaterial({ color: '#e4475b', roughness: 0.6 }),
      );
      blade.rotation.z = (i * Math.PI) / 4;
      wheel.add(blade);
    }
    g.add(wheel);
    spinnersOut.push(wheel);
  }

  // Stable mini sleigh parked outside at Lv 2+
  if (meta.id === 'stable' && level >= 2) {
    const sleigh = new THREE.Group();
    sleigh.position.set(1.1, 0.44, baseD / 2 + 0.55);
    const sMat = new THREE.MeshStandardMaterial({ color: '#b82e3e', roughness: 0.48 });
    sleigh.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.5), sMat));
    const rLeft = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.06), goldMat);
    rLeft.position.set(0, -0.18, 0.2);
    const rRight = rLeft.clone();
    rRight.position.z = -0.2;
    sleigh.add(rLeft, rRight);
    g.add(sleigh);
  }

  // Lv 3 festive garlands along the front roofline!
  if (level >= 3) {
    addFestiveString(
      g,
      new THREE.Vector3(-baseW / 2, 0.26 + bodyH, baseD / 2 + 0.05),
      new THREE.Vector3(baseW / 2, 0.26 + bodyH, baseD / 2 + 0.05),
      0.34,
      8,
      bulbsOut,
    );
  }

  const interactive: TownInteractiveTarget = {
    kind: 'building',
    id: meta.id,
    label: unlocked
      ? `${meta.name} (ур. ${level}/3) — нажать для улучшения`
      : `${meta.name} — требуется: ${meta.unlockRequirement?.label ?? ''}`,
  };

  // Build crisp unstyled label sprite separately (placed into labelsGroup overlay)
  let label: THREE.Sprite;
  let labelY: number;
  if (!unlocked) {
    label = makeBadgeSprite(
      meta.name,
      'Закрыто',
      '#b6c4de',
      getBadgeScale(meta.id === 'factory' ? 'factory' : 'building'),
    );
    labelY = 0.26 + bodyH + 2.05;
  } else {
    label = makeBadgeSprite(
      meta.name,
      `Ур. ${level}/3`,
      level === 3 ? '#6be0a6' : '#ffd76a',
      getBadgeScale(meta.id === 'factory' ? 'factory' : 'building'),
    );
    labelY = 0.26 + bodyH + (meta.id === 'factory' ? 2.7 : 2.25);
  }
  label.userData.interactive = interactive;

  addShadows(g, true, true);
  setInteractive(g, interactive);
  return { group: g, label, labelY, interactive };
}

function buildPersonalCottage(
  profile: TownProfileRecord,
  isMine: boolean,
  bulbsOut: AnimatedBulbRef[],
  smokeOut: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; speed: number }>,
): { group: THREE.Group; label: THREE.Sprite; labelY: number; interactive: TownInteractiveTarget } {
  const g = new THREE.Group();
  const lv = profile.cottageLv;
  const wallMat = new THREE.MeshStandardMaterial({ color: profile.cottageWallColor, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: profile.cottageRoofColor, roughness: 0.78 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#eff4fc', roughness: 0.92 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6b472f', roughness: 0.85 });

  // Garden plot base
  const plot = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.12, 2.0),
    new THREE.MeshStandardMaterial({ color: '#dce6f2', roughness: 0.95 }),
  );
  plot.position.y = 0.06;
  g.add(plot);

  const w = 1.45 + lv * 0.12;
  const h = 1.05 + lv * 0.18;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.92), wallMat);
  body.position.y = 0.12 + h / 2;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 0.92 + lv * 0.08, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.12 + h + 0.42;
  g.add(roof);

  const snowRim = new THREE.Mesh(new THREE.ConeGeometry(w * 0.81, 0.22, 4), snowMat);
  snowRim.rotation.y = Math.PI / 4;
  snowRim.position.y = 0.12 + h + 0.08;
  g.add(snowRim);

  // Door + glowing windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.08), woodMat);
  door.position.set(0, 0.43, (w * 0.92) / 2 + 0.01);
  g.add(door);

  const winL = buildWindowPane(0.28, 0.28, lv >= 1 || isMine);
  winL.position.set(-0.42, 0.62, (w * 0.92) / 2 + 0.02);
  const winR = buildWindowPane(0.28, 0.28, lv >= 1 || isMine);
  winR.position.set(0.42, 0.62, (w * 0.92) / 2 + 0.02);
  g.add(winL, winR);

  // Lv 1+: Cozy chimney with smoke
  if (lv >= 1) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.26), woodMat);
    ch.position.set(0.42, 0.12 + h + 0.55, -0.2);
    g.add(ch);
    buildSmokePuffs(g, 0.42, 0.12 + h + 1.0, -0.2, smokeOut);
  }

  // Lv 2+: Yard fence + mini evergreen
  if (lv >= 2) {
    const tree = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.78, 8),
      new THREE.MeshStandardMaterial({ color: '#1f6f46', roughness: 0.84 }),
    );
    tree.position.set(-0.78, 0.52, 0.66);
    g.add(tree);
    const fence = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.06), woodMat);
    fence.position.set(0, 0.22, 0.94);
    g.add(fence);
  }

  // Lv 3: Festive garland along front eaves!
  if (lv >= 3) {
    addFestiveString(
      g,
      new THREE.Vector3(-w / 2, 0.12 + h, (w * 0.92) / 2 + 0.06),
      new THREE.Vector3(w / 2, 0.12 + h, (w * 0.92) / 2 + 0.06),
      0.24,
      6,
      bulbsOut,
    );
  }

  const interactive: TownInteractiveTarget = {
    kind: 'cottage',
    id: profile.uid,
    label: isMine
      ? `Ваш домик (ур. ${lv}/3) — улучшить и перекрасить`
      : `Домик участника ${profile.displayName} (ур. ${lv}/3)`,
  };

  const label = makeBadgeSprite(
    profile.displayName,
    isMine ? `Ваш дом · Ур. ${lv}/3` : `Дом · Ур. ${lv}/3`,
    isMine ? '#ffd76a' : '#9ad1f5',
    getBadgeScale('cottage'),
  );
  label.userData.interactive = interactive;
  const labelY = 0.12 + h + 1.85;

  addShadows(g, true, true);
  setInteractive(g, interactive);
  return { group: g, label, labelY, interactive };
}

export function buildTownEnvironment(): BuiltTownRefs {
  const root = new THREE.Group();
  root.name = 'TownRoot';

  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];

  // Natural snowy terrain extending outward so there are NO indoor walls floating in a void
  const terrainGeo = new THREE.CylinderGeometry(20, 22, 0.9, 40);
  const terrainMat = new THREE.MeshStandardMaterial({ color: '#e6eef7', roughness: 0.96, metalness: 0 });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.position.y = -0.45;
  terrain.receiveShadow = true;
  root.add(terrain);

  // Subtle snowy cobblestone plaza center
  const plazaGeo = new THREE.CylinderGeometry(4.2, 4.35, 0.08, 32);
  const plazaMat = new THREE.MeshStandardMaterial({
    color: '#c4cdd9',
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = 0.02;
  plaza.receiveShadow = true;
  root.add(plaza);

  // Radial paths connecting the square to all 6 buildings + cottage lane
  const pathMat = new THREE.MeshStandardMaterial({
    color: '#b8c3d4',
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  TOWN_BUILDINGS.forEach((b) => {
    const len = Math.hypot(b.position[0], b.position[1]);
    const path = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, len), pathMat);
    path.position.set(b.position[0] / 2, 0.02, b.position[1] / 2);
    path.rotation.y = Math.atan2(b.position[0], b.position[1]);
    path.receiveShadow = true;
    root.add(path);
  });

  // Perimeter forest grove of snowy pine trees via InstancedMesh
  const treeCount = 46;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 0.8, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#593b27', roughness: 0.95 });
  const coneGeo = new THREE.ConeGeometry(0.95, 2.3, 8);
  const coneMat = new THREE.MeshStandardMaterial({ color: '#216b46', roughness: 0.88 });
  const snowConeGeo = new THREE.ConeGeometry(0.76, 1.05, 8);
  const snowConeMat = new THREE.MeshStandardMaterial({ color: '#eff4fc', roughness: 0.94 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, treeCount);
  const snowCaps = new THREE.InstancedMesh(snowConeGeo, snowConeMat, treeCount);
  trunks.castShadow = true;
  cones.castShadow = true;
  cones.receiveShadow = true;
  const temp = new THREE.Object3D();
  const cVar = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.09;
    const dist = 11.4 + ((i * 37) % 10) * 0.58;
    const scale = 0.78 + ((i * 23) % 7) * 0.09;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;

    temp.position.set(px, 0.4 * scale, pz);
    temp.rotation.set(0, angle, 0);
    temp.scale.setScalar(scale);
    temp.updateMatrix();
    trunks.setMatrixAt(i, temp.matrix);

    temp.position.set(px, 1.7 * scale, pz);
    temp.updateMatrix();
    cones.setMatrixAt(i, temp.matrix);
    cVar.setHSL(0.41 + ((i % 5) - 2) * 0.012, 0.48, 0.25 + (i % 4) * 0.025);
    cones.setColorAt(i, cVar);

    temp.position.set(px, 2.38 * scale, pz);
    temp.updateMatrix();
    snowCaps.setMatrixAt(i, temp.matrix);
  }
  trunks.computeBoundingSphere();
  cones.computeBoundingSphere();
  snowCaps.computeBoundingSphere();
  root.add(trunks, cones, snowCaps);

  // Soft snow particles floating across the entire town
  const flakeCount = getOptimalSnowCount(320);
  const flakePos = new Float32Array(flakeCount * 3);
  for (let i = 0; i < flakeCount; i++) {
    flakePos[i * 3] = (Math.random() - 0.5) * 28;
    flakePos[i * 3 + 1] = Math.random() * 11 + 0.5;
    flakePos[i * 3 + 2] = (Math.random() - 0.5) * 28;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  const snowMat = new THREE.PointsMaterial({
    color: '#ffffff',
    size: 0.14,
    transparent: true,
    opacity: 0.85,
  });
  const snowMesh = new THREE.Points(snowGeo, snowMat);
  root.add(snowMesh);

  const buildingsGroup = new THREE.Group();
  const cottagesGroup = new THREE.Group();
  const labelsGroup = new THREE.Group();
  const decorGroup = new THREE.Group();
  const animalsGroup = new THREE.Group();
  root.add(buildingsGroup, cottagesGroup, decorGroup, animalsGroup);

  return {
    root,
    buildingsGroup,
    cottagesGroup,
    labelsGroup,
    decorGroup,
    animalsGroup,
    snowMesh,
    garlandBulbs: [],
    animals: [],
    trainGroup: null,
    spinners: [],
    smokePuffs: [],
    disposables,
  };
}

function disposeChildren(group: THREE.Group): void {
  group.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material & { map?: THREE.Texture | null };
    if (mat?.map) mat.map.dispose();
    if (mat?.dispose) mat.dispose();
  });
  group.clear();
}

export function populateTown(
  refs: BuiltTownRefs,
  state: TownStateRecord,
  profiles: TownProfileRecord[],
  currentUid: string | null,
): void {
  disposeChildren(refs.buildingsGroup);
  disposeChildren(refs.cottagesGroup);
  disposeChildren(refs.labelsGroup);
  disposeChildren(refs.decorGroup);
  disposeChildren(refs.animalsGroup);
  refs.garlandBulbs = [];
  refs.animals = [];
  refs.spinners = [];
  refs.smokePuffs = [];
  refs.trainGroup = null;

  // 1. All 6 progressive shared buildings + their animal villagers
  TOWN_BUILDINGS.forEach((meta, idx) => {
    const lv = getBuildingLevel(state, meta.id);
    const unlocked = isBuildingUnlocked(state, meta.id);
    const built = buildTownBuilding(
      meta,
      lv,
      unlocked,
      refs.garlandBulbs,
      refs.spinners,
      refs.smokePuffs,
    );
    built.group.position.set(meta.position[0], 0, meta.position[1]);
    built.group.rotation.y = meta.rotationY;
    refs.buildingsGroup.add(built.group);

    built.label.position.set(meta.position[0], built.labelY, meta.position[1]);
    refs.labelsGroup.add(built.label);

    // Spawn animated animal villager near the building once restored (Lv >= 1)
    if (lv >= 1) {
      const animal = buildCuteAnimal(meta.animalKind);
      const center = new THREE.Vector2(meta.position[0] * 0.62, meta.position[1] * 0.62);
      animal.position.set(center.x, 0, center.y);
      refs.animalsGroup.add(animal);
      refs.animals.push({
        group: animal,
        center,
        radius: 0.72,
        speed: 0.72 + (idx % 3) * 0.14,
        phase: idx * 1.15,
      });
    }
  });

  // 2. Personal cottages lane (player's cottage front-center-left + up to 3 family neighbors)
  const sortedProfiles = [...profiles].sort((a, b) => {
    if (a.uid === currentUid) return -1;
    if (b.uid === currentUid) return 1;
    return a.displayName.localeCompare(b.displayName);
  });
  const cottageSlots: Array<[number, number, number]> = [
    [-3.1, 4.9, 0.35],
    [3.1, 4.9, -0.35],
    [-4.8, 0.1, 1.35],
    [4.8, 0.1, -1.35],
  ];
  sortedProfiles.slice(0, cottageSlots.length).forEach((prof, idx) => {
    const slot = cottageSlots[idx];
    const built = buildPersonalCottage(
      prof,
      prof.uid === currentUid,
      refs.garlandBulbs,
      refs.smokePuffs,
    );
    built.group.position.set(slot[0], 0, slot[1]);
    built.group.rotation.y = slot[2];
    refs.cottagesGroup.add(built.group);

    built.label.position.set(slot[0], built.labelY, slot[1]);
    refs.labelsGroup.add(built.label);
  });

  // 3. Central Square & 6 unlockable shared decorations
  // Always show a cozy small starter evergreen in the center if Rink isn't unlocked yet
  const tree = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.18 - i * 0.22, 1.05, 10),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#186640' : '#207a4e', roughness: 0.82 }),
    );
    cone.position.y = 0.75 + i * 0.56;
    tree.add(cone);
  }
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24),
    new THREE.MeshStandardMaterial({
      color: '#ffd766',
      emissive: new THREE.Color('#ffbf3f'),
      emissiveIntensity: 0.9,
      metalness: 0.8,
      roughness: 0.22,
    }),
  );
  star.position.y = 3.2;
  tree.add(star);
  refs.spinners.push(star);

  if (state.decorRink) {
    const ice = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 2.85, 0.08, 32),
      new THREE.MeshStandardMaterial({
        color: '#9fd7f7',
        emissive: new THREE.Color('#3b739e'),
        emissiveIntensity: 0.25,
        roughness: 0.14,
        metalness: 0.25,
      }),
    );
    ice.position.y = 0.06;
    const curb = new THREE.Mesh(
      new THREE.TorusGeometry(2.88, 0.1, 8, 32),
      new THREE.MeshStandardMaterial({ color: '#eef4fc', roughness: 0.88 }),
    );
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.09;
    refs.decorGroup.add(ice, curb);
  }
  refs.decorGroup.add(tree);

  // Street Lanterns
  if (state.decorLanterns) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.07, 1.9, 6),
        new THREE.MeshStandardMaterial({ color: '#262b38', roughness: 0.55, metalness: 0.5 }),
      );
      pole.position.set(Math.cos(a) * 3.85, 0.95, Math.sin(a) * 3.85);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 8),
        new THREE.MeshStandardMaterial({
          color: '#ffe8a8',
          emissive: new THREE.Color('#ffb84d'),
          emissiveIntensity: 1.5,
        }),
      );
      lamp.position.set(Math.cos(a) * 3.85, 1.98, Math.sin(a) * 3.85);
      refs.decorGroup.add(pole, lamp);
    }
  }

  // Snowman Alley
  if (state.decorSnowmen) {
    [
      [-2.1, -1.9],
      [2.1, -1.9],
      [0, 2.3],
    ].forEach(([sx, sz], idx) => {
      const sm = new THREE.Group();
      const sMat = new THREE.MeshStandardMaterial({ color: '#f5f8fc', roughness: 0.92 });
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), sMat);
      b1.position.y = 0.3;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), sMat);
      b2.position.y = 0.72;
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), sMat);
      b3.position.y = 1.04;
      const scarf = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.04, 6, 14),
        new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? '#d93848' : '#2f8f6b', roughness: 0.8 }),
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.9;
      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.035, 0.18, 6),
        new THREE.MeshStandardMaterial({ color: '#ed7d2f', roughness: 0.7 }),
      );
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 1.04, 0.21);
      sm.add(b1, b2, b3, scarf, nose);
      sm.position.set(sx, 0, sz);
      refs.decorGroup.add(sm);
    });
  }

  // Glowing Festive Entry Arch facing the Gift Factory
  if (state.decorArch) {
    const arch = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#a83c48', roughness: 0.65 });
    const leftP = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.8, 10), pillarMat);
    leftP.position.set(-1.6, 1.4, 0);
    const rightP = leftP.clone();
    rightP.position.x = 1.6;
    const topArc = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.16, 8, 22, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#1d6b44', roughness: 0.8 }),
    );
    topArc.position.set(0, 2.6, 0);
    arch.add(leftP, rightP, topArc);
    addFestiveString(
      arch,
      new THREE.Vector3(-1.55, 2.75, 0.16),
      new THREE.Vector3(1.55, 2.75, 0.16),
      -0.95,
      10,
      refs.garlandBulbs,
    );
    arch.position.set(0, 0, -3.55);
    refs.decorGroup.add(arch);
  }

  // Orbiting Miniature Christmas Train!
  if (state.decorTrain) {
    const trainOrbit = new THREE.Group();
    const trainBody = new THREE.Group();
    trainBody.position.set(3.4, 0.22, 0);
    const loco = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.42, 0.78),
      new THREE.MeshStandardMaterial({ color: '#c93848', roughness: 0.5 }),
    );
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.08, 0.42),
      new THREE.MeshStandardMaterial({ color: '#ffd452', metalness: 0.6, roughness: 0.35 }),
    );
    roof.position.set(0, 0.25, -0.14);
    const car1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.32, 0.62),
      new THREE.MeshStandardMaterial({ color: '#2f8f6b', roughness: 0.55 }),
    );
    car1.position.set(0, -0.05, -0.82);
    const car2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.32, 0.62),
      new THREE.MeshStandardMaterial({ color: '#38689e', roughness: 0.55 }),
    );
    car2.position.set(0, -0.05, -1.56);
    trainBody.add(loco, roof, car1, car2);
    trainOrbit.add(trainBody);
    refs.decorGroup.add(trainOrbit);
    refs.trainGroup = trainOrbit;
  }

  addShadows(refs.decorGroup, true, true);
}
