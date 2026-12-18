import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GIFT_PALETTES, ROOM_MODEL_CONFIG } from './roomConfig';
import { createNameTagTexture, type RoomTextureSet } from './textures';

export interface InteractiveTarget {
  id: string;
  label: string;
  kind: 'desk' | 'window' | 'door' | 'wish' | 'gift' | 'lamp';
  wishId?: string;
}

export interface GarlandBulbRef {
  mesh: THREE.Mesh;
  baseColor: THREE.Color;
  phase: number;
}

export interface BuiltRoomRefs {
  root: THREE.Group;
  walls: THREE.Object3D[];
  skyMesh: THREE.Mesh | null;
  orbMesh: THREE.Mesh | null;
  snowflakes: THREE.Mesh[];
  treeGroup: THREE.Group;
  starGroup: THREE.Group | null;
  fairyLightsMesh: THREE.InstancedMesh | null;
  fairyLightData: Array<{ angle: number; y: number; r: number; color: THREE.Color }>;
  ornamentsGroup: THREE.Group;
  giftsGroup: THREE.Group;
  deskHighlight: THREE.Mesh | null;
  doorGroup: THREE.Object3D | null;
  windowGroup: THREE.Object3D | null;
  deskGroup: THREE.Object3D | null;
  floorLampLight: THREE.PointLight | null;
  floorLampShade: THREE.Mesh | null;
  floorLampBulb: THREE.Mesh | null;
  garlandBulbs: GarlandBulbRef[];
  doorPivot: THREE.Group | null;
  santaPeeker: THREE.Group | null;
  santaWaveArm: THREE.Object3D | null;
  sleighGroup: THREE.Group | null;
  isCustomGlb: boolean;
}

function setInteractive(obj: THREE.Object3D, target: InteractiveTarget): void {
  obj.userData.interactive = target;
  obj.traverse((child) => {
    child.userData.interactive = target;
  });
}

function addShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export function createWallGroup(
  index: number,
  wallMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
  capMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  g.name = `Wall_${index}`;
  g.rotation.y = (index * Math.PI) / 2;

  const panel = new THREE.Mesh(new THREE.BoxGeometry(10.32, 4.85, 0.22), wallMat);
  panel.position.set(0, 2.425, -5.08);
  panel.castShadow = false;
  panel.receiveShadow = true;
  g.add(panel);

  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(10.12, 0.24, 0.08), trimMat);
  baseboard.position.set(0, 0.12, -4.94);
  baseboard.receiveShadow = true;
  g.add(baseboard);

  const topCap = new THREE.Mesh(new THREE.BoxGeometry(10.36, 0.08, 0.28), capMat);
  topCap.position.set(0, 4.88, -5.08);
  g.add(topCap);

  return g;
}

function buildBookshelf(
  x: number,
  z: number,
  trimMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  ajarLeft = false,
): THREE.Group {
  const shelf = new THREE.Group();
  shelf.position.set(x, 0, z);

  // Back & frame
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 3.6, 0.44), trimMat);
  body.position.set(0, 1.8, 0);
  shelf.add(body);

  // Top crown molding
  const crown = new THREE.Mesh(new THREE.BoxGeometry(2.29, 0.14, 0.56), trimMat);
  crown.position.set(0, 3.64, 0.05);
  shelf.add(crown);

  // Dark inner recess planes for shelf bays so colorful books pop cleanly
  const recessMat = new THREE.MeshStandardMaterial({ color: '#9f927e', roughness: 0.94, metalness: 0 });
  const plankMat = new THREE.MeshStandardMaterial({ color: '#d4c8b4', roughness: 0.76, metalness: 0.03 });
  const cabDoorMat = new THREE.MeshStandardMaterial({ color: '#d8cdb9', roughness: 0.74, metalness: 0.03 });
  const cabGapMat = new THREE.MeshStandardMaterial({ color: '#948774', roughness: 0.95, metalness: 0 });
  const shelfYs = [1.55, 2.22, 2.88];
  shelfYs.forEach((sy) => {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.56, 0.06), recessMat);
    bay.position.set(0, sy + 0.28, 0.21);
    shelf.add(bay);

    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.07, 0.48), plankMat);
    plank.position.set(0, sy, 0.03);
    shelf.add(plank);
  });

  // Recessed interior shadow plane behind lower cabinet doors
  const cabBack = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.28, 0.04), cabGapMat);
  cabBack.position.set(0, 0.72, 0.205);
  shelf.add(cabBack);

  // Lower cabinet doors
  const doorGeo = new THREE.BoxGeometry(0.90, 1.22, 0.06);
  const leftPivot = new THREE.Group();
  leftPivot.position.set(-0.94, 0.72, 0.235);
  const leftDoor = new THREE.Mesh(doorGeo, cabDoorMat);
  leftDoor.position.set(0.46, 0, 0);
  leftPivot.add(leftDoor);
  const leftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), brassMat);
  leftKnob.position.set(0.80, 0.06, 0.05);
  leftPivot.add(leftKnob);
  if (ajarLeft) leftPivot.rotation.y = -0.35;
  shelf.add(leftPivot);

  const rightDoor = new THREE.Mesh(doorGeo, cabDoorMat);
  rightDoor.position.set(0.48, 0.72, 0.235);
  shelf.add(rightDoor);
  const rightKnob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), brassMat);
  rightKnob.position.set(0.14, 0.78, 0.285);
  shelf.add(rightKnob);

  // Colorful books rows
  const bookColors = ['#b23b3b', '#2f8f6b', '#d9a441', '#46649c', '#7a4b8f', '#c96f3a'];
  shelfYs.forEach((sy, rowIdx) => {
    for (let i = 0; i < 8; i++) {
      if ((rowIdx === 1 && i === 5) || (rowIdx === 2 && i === 2)) continue;
      const bw = 0.13 + ((i + rowIdx) % 3) * 0.02;
      const bh = 0.34 + ((i * 3 + rowIdx) % 4) * 0.045;
      const bMat = new THREE.MeshStandardMaterial({
        color: bookColors[(i + rowIdx * 2) % bookColors.length],
        roughness: 0.72,
        metalness: 0.04,
      });
      const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.26), bMat);
      book.position.set(-0.78 + i * 0.21, sy + 0.035 + bh / 2, 0.14);
      if (rowIdx === 2 && i === 6) book.rotation.z = -0.18;
      shelf.add(book);
    }
  });

  addShadows(shelf, true, true);
  return shelf;
}

function buildCoatRack(woodMat: THREE.MeshStandardMaterial, brassMat: THREE.MeshStandardMaterial): THREE.Group {
  const rack = new THREE.Group();
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.26, 0.14, 10), woodMat);
  basePlate.position.y = 0.07;
  rack.add(basePlate);

  for (let i = 0; i < 3; i++) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.42), woodMat);
    const a = (i * Math.PI * 2) / 3;
    leg.position.set(Math.sin(a) * 0.18, 0.05, Math.cos(a) * 0.18);
    leg.rotation.y = a;
    rack.add(leg);
  }

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 2.25, 10), woodMat);
  pole.position.y = 1.2;
  rack.add(pole);

  for (let i = 0; i < 4; i++) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.28, 6), brassMat);
    const a = (i * Math.PI) / 2 + 0.3;
    peg.position.set(Math.sin(a) * 0.11, 2.02, Math.cos(a) * 0.11);
    peg.rotation.z = Math.cos(a) * 0.7;
    peg.rotation.x = -Math.sin(a) * 0.7;
    rack.add(peg);
  }

  // Winter scarf draped on rack
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#9c2d38', roughness: 0.92, metalness: 0 });
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 16), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.88;
  rack.add(scarf);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 0.05), scarfMat);
  tail.position.set(0.11, 1.56, 0.06);
  tail.rotation.z = -0.14;
  rack.add(tail);

  // Felt hat on top
  const hatMat = new THREE.MeshStandardMaterial({ color: '#3b3d4a', roughness: 0.9, metalness: 0 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 14), hatMat);
  brim.position.set(0, 2.34, 0);
  rack.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.19, 14), hatMat);
  crown.position.set(0, 2.44, 0);
  rack.add(crown);

  addShadows(rack, true, true);
  return rack;
}

function buildSofa(): THREE.Group {
  const sofa = new THREE.Group();
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#875736', roughness: 0.66, metalness: 0.05 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#4d2f1c', roughness: 0.75, metalness: 0.05 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#e6dac1', roughness: 0.9, metalness: 0 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: '#c44b45', roughness: 0.88, metalness: 0 });

  // 4 short wooden legs
  [
    [-1.12, -0.44],
    [1.12, -0.44],
    [-1.12, 0.44],
    [1.12, 0.44],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.038, 0.22, 8), darkWoodMat);
    leg.position.set(lx, 0.11, lz);
    sofa.add(leg);
  });

  // Base deck
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.34, 1.08), leatherMat);
  base.position.set(0, 0.39, 0);
  sofa.add(base);

  // Backrest
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.88, 0.28), leatherMat);
  back.position.set(0, 0.84, -0.42);
  sofa.add(back);

  // Armrests
  [-1.16, 1.16].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 1.08), leatherMat);
    arm.position.set(ax, 0.68, 0);
    sofa.add(arm);
  });

  // 2 seat cushions
  [-0.5, 0.5].forEach((cx) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.78), cushionMat);
    seat.position.set(cx, 0.64, 0.08);
    sofa.add(seat);
  });

  // Cozy festive throw pillow
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.15), pillowMat);
  pillow.position.set(-0.78, 0.92, -0.18);
  pillow.rotation.set(-0.22, 0.25, 0.15);
  sofa.add(pillow);

  addShadows(sofa, true, true);
  return sofa;
}

function buildWritingDesk(textures: RoomTextureSet): {
  group: THREE.Group;
  paperHighlight: THREE.Mesh;
} {
  const desk = new THREE.Group();
  desk.name = ROOM_MODEL_CONFIG.nodes.desk;

  const woodDark = new THREE.MeshStandardMaterial({ color: '#4f3524', roughness: 0.58, metalness: 0.05 });
  const woodMid = new THREE.MeshStandardMaterial({ color: '#6b4730', roughness: 0.64, metalness: 0.04 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#e2b64d', roughness: 0.28, metalness: 0.88 });
  const paperMat = new THREE.MeshStandardMaterial({
    map: textures.parchment,
    roughness: 0.88,
    metalness: 0,
    emissive: new THREE.Color('#fff0c8'),
    emissiveIntensity: 0.14,
  });
  const glassInkMat = new THREE.MeshPhysicalMaterial({
    color: '#1b2848',
    roughness: 0.14,
    metalness: 0.2,
    clearcoat: 1.0,
  });

  // Tapered legs
  [
    [-0.88, -0.44],
    [0.88, -0.44],
    [-0.88, 0.44],
    [0.88, 0.44],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.036, 0.86, 8), woodDark);
    leg.position.set(lx, 0.43, lz);
    desk.add(leg);
  });

  // Apron frame with drawers
  const apron = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.22, 0.96), woodDark);
  apron.position.set(0, 0.78, 0);
  desk.add(apron);

  [-0.48, 0.48].forEach((dx) => {
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.05), woodMid);
    drawer.position.set(dx, 0.78, 0.49);
    desk.add(drawer);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), brassMat);
    knob.position.set(dx, 0.78, 0.54);
    desk.add(knob);
  });

  // Beveled tabletop
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.09, 1.12), woodMid);
  top.position.set(0, 0.935, 0);
  desk.add(top);

  // Desk blotter mat
  const blotter = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.018, 0.72),
    new THREE.MeshStandardMaterial({ color: '#2b4d40', roughness: 0.92, metalness: 0 }),
  );
  blotter.position.set(-0.12, 0.988, 0.04);
  desk.add(blotter);

  // Stacked spare parchment sheets
  const underSheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.014, 0.44),
    new THREE.MeshStandardMaterial({ color: '#f3e7ce', roughness: 0.92, metalness: 0 }),
  );
  underSheet.position.set(-0.16, 1.005, 0.05);
  underSheet.rotation.y = -0.14;
  desk.add(underSheet);

  // Hero Santa Letter Sheet (clickable highlight)
  const letterSheet = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.018, 0.44), paperMat);
  letterSheet.position.set(-0.11, 1.018, 0.04);
  letterSheet.rotation.y = 0.06;
  desk.add(letterSheet);

  // Glass Inkwell + Brass collar
  const inkBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 12), glassInkMat);
  inkBase.position.set(0.32, 1.05, -0.12);
  desk.add(inkBase);
  const inkRim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.05, 12), brassMat);
  inkRim.position.set(0.32, 1.135, -0.12);
  desk.add(inkRim);

  // Feather Quill Pen leaning in inkwell
  const quillGroup = new THREE.Group();
  quillGroup.position.set(0.32, 1.14, -0.12);
  quillGroup.rotation.set(-0.28, 0.4, -0.35);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.016, 0.56, 6),
    new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.6, metalness: 0 }),
  );
  shaft.position.y = 0.28;
  quillGroup.add(shaft);
  const feather = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.36, 0.016),
    new THREE.MeshStandardMaterial({ color: '#e64c58', roughness: 0.78, metalness: 0 }),
  );
  feather.position.y = 0.4;
  quillGroup.add(feather);
  desk.add(quillGroup);

  // Warm brass desk lamp so the desk glows gently as an interactive focal cue
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.06, 14), brassMat);
  lampBase.position.set(-0.7, 1.01, -0.26);
  desk.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.56, 10), brassMat);
  lampStem.position.set(-0.7, 1.31, -0.26);
  desk.add(lampStem);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.24, 14, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#ffdf8c',
      emissive: new THREE.Color('#ffbe55'),
      emissiveIntensity: 0.8,
      roughness: 0.4,
      side: THREE.DoubleSide,
    }),
  );
  lampShade.position.set(-0.62, 1.56, -0.22);
  lampShade.rotation.z = -0.22;
  desk.add(lampShade);

  // Small wooden chair tucked neatly in front of desk
  const chair = new THREE.Group();
  chair.position.set(-0.1, 0, 0.72);
  chair.rotation.y = Math.PI + 0.18;
  [
    [-0.24, -0.24],
    [0.24, -0.24],
    [-0.24, 0.24],
    [0.24, 0.24],
  ].forEach(([cx, cz]) => {
    const cleg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.52, 8), woodDark);
    cleg.position.set(cx, 0.26, cz);
    chair.add(cleg);
  });
  const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.58), woodMid);
  cSeat.position.set(0, 0.53, 0);
  chair.add(cSeat);
  const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.54, 0.06), woodDark);
  cBack.position.set(0, 0.83, -0.26);
  chair.add(cBack);
  desk.add(chair);

  const deskBulbLight = new THREE.PointLight('#ffcf86', 2.8, 5.8, 1.55);
  deskBulbLight.position.set(-0.62, 1.44, -0.22);
  desk.add(deskBulbLight);

  addShadows(desk, true, true);
  setInteractive(desk, {
    id: 'desk',
    label: 'Письменный стол — написать письмо Деду Морозу',
    kind: 'desk',
  });

  return { group: desk, paperHighlight: letterSheet };
}

export function buildFloorLamp(
  woodMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
): {
  group: THREE.Group;
  light: THREE.PointLight;
  shade: THREE.Mesh;
  bulb: THREE.Mesh;
} {
  const lamp = new THREE.Group();
  lamp.name = 'FloorLamp_Sofa';

  // Weighted stepped pedestal base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.08, 18), woodMat);
  base.position.y = 0.04;
  lamp.add(base);
  const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.07, 14), brassMat);
  baseCollar.position.y = 0.11;
  lamp.add(baseCollar);

  // Tall turned pole + decorative brass ring
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 2.38, 12), woodMat);
  pole.position.y = 1.32;
  lamp.add(pole);
  const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 8, 16), brassMat);
  midRing.rotation.x = Math.PI / 2;
  midRing.position.y = 1.55;
  lamp.add(midRing);

  // Brass socket & inner warm bulb
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.12, 12), brassMat);
  socket.position.y = 2.48;
  lamp.add(socket);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fff6d6',
    emissive: new THREE.Color('#ffcf75'),
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), bulbMat);
  bulb.position.y = 2.58;
  lamp.add(bulb);

  // Classic warm fabric lampshade
  const shadeMat = new THREE.MeshStandardMaterial({
    color: '#fff0cc',
    emissive: new THREE.Color('#ffc466'),
    emissiveIntensity: 0.85,
    roughness: 0.88,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.44, 0.48, 22, 1, true), shadeMat);
  shade.position.y = 2.66;
  lamp.add(shade);

  // Top & bottom subtle shade trim rings
  const trimTop = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.012, 6, 24), brassMat);
  trimTop.rotation.x = Math.PI / 2;
  trimTop.position.y = 2.9;
  lamp.add(trimTop);
  const trimBot = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.012, 6, 24), brassMat);
  trimBot.rotation.x = Math.PI / 2;
  trimBot.position.y = 2.42;
  lamp.add(trimBot);

  // Pull chain toggle bead
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 5), brassMat);
  chain.position.set(0.11, 2.34, 0.08);
  lamp.add(chain);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), brassMat);
  bead.position.set(0.11, 2.22, 0.08);
  lamp.add(bead);

  // Bright warm pool light illuminating sofa, rug & wall
  const light = new THREE.PointLight('#ffca7a', 8.2, 10.5, 1.55);
  light.position.set(0, 2.52, 0);
  lamp.add(light);

  addShadows(lamp, true, true);
  // Don't let the open shade self-shadow block its own light cleanly
  shade.castShadow = false;
  bulb.castShadow = false;

  setInteractive(lamp, {
    id: 'floor_lamp',
    label: 'Торшер — включить / выключить свет',
    kind: 'lamp',
  });

  return { group: lamp, light, shade, bulb };
}

export function buildWallGarland(wallIndex: number): {
  group: THREE.Group;
  bulbs: GarlandBulbRef[];
} {
  const garland = new THREE.Group();
  garland.name = `Garland_${wallIndex}`;
  const wireMat = new THREE.MeshStandardMaterial({ color: '#1b3829', roughness: 0.8, metalness: 0.1 });
  const bulbGeo = new THREE.SphereGeometry(0.088, 10, 8);
  const palette = ['#ff5f6d', '#ffd166', '#4ad68c', '#5db7ff', '#ff9e59', '#c78cff'];

  const swags = 3;
  const xStart = -4.92;
  const xEnd = 4.92;
  const span = (xEnd - xStart) / swags;
  const yTop = 4.68;
  const sag = 0.66;
  const zPos = -4.88;
  const bulbs: GarlandBulbRef[] = [];

  for (let s = 0; s < swags; s++) {
    const sx0 = xStart + s * span;
    const pts: THREE.Vector3[] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = sx0 + u * span;
      // Graceful parabola curve hanging from the ceiling line
      const y = yTop - sag * (1 - (2 * u - 1) * (2 * u - 1));
      pts.push(new THREE.Vector3(x, y, zPos));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.022, 6, false), wireMat);
    tube.castShadow = false;
    garland.add(tube);

    const bulbsPerSwag = 9;
    for (let b = 0; b < bulbsPerSwag; b++) {
      const u = (b + 0.5) / bulbsPerSwag;
      const bx = sx0 + u * span;
      const by = yTop - sag * (1 - (2 * u - 1) * (2 * u - 1)) - 0.072;
      const colorHex = palette[(b + s * 2 + wallIndex) % palette.length];
      const baseColor = new THREE.Color(colorHex);
      const bMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor.clone(),
        emissiveIntensity: 1.35,
        roughness: 0.22,
      });
      const bulb = new THREE.Mesh(bulbGeo, bMat);
      bulb.position.set(bx, by, zPos + 0.02);
      garland.add(bulb);
      bulbs.push({
        mesh: bulb,
        baseColor,
        phase: wallIndex * 1.7 + s * 2.1 + b * 0.65,
      });
    }
  }

  return { group: garland, bulbs };
}

function buildChristmasTree(): {
  treeGroup: THREE.Group;
  starGroup: THREE.Group;
  fairyLightsMesh: THREE.InstancedMesh;
  fairyLightData: Array<{ angle: number; y: number; r: number; color: THREE.Color }>;
} {
  const tree = new THREE.Group();
  tree.name = ROOM_MODEL_CONFIG.nodes.treeAnchor;

  // Decorative base stand (red enamel + gold collar)
  const standMat = new THREE.MeshStandardMaterial({ color: '#a82c3a', roughness: 0.36, metalness: 0.32 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#ffd562', roughness: 0.22, metalness: 0.9 });
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.56, 0.52, 14), standMat);
  stand.position.y = 0.26;
  tree.add(stand);
  const standRim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.04, 8, 20), goldMat);
  standRim.rotation.x = Math.PI / 2;
  standRim.position.y = 0.52;
  tree.add(standRim);

  // Trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 0.9, 10),
    new THREE.MeshStandardMaterial({ color: '#593722', roughness: 0.92, metalness: 0 }),
  );
  trunk.position.y = 0.82;
  tree.add(trunk);

  // 7 sculpted ruffled evergreen tiers
  const tierColors = ['#155f3d', '#1c7349', '#166340', '#207a4d', '#176743', '#238252', '#1a6e46'];
  for (let k = 0; k < 7; k++) {
    const r = 1.92 - k * 0.22;
    const h = 1.06;
    const geo = new THREE.ConeGeometry(r, h, 24, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < h * 0.45) {
        const angle = Math.atan2(pos.getZ(i), pos.getX(i));
        const spoke = Math.round((angle * 24) / (2 * Math.PI));
        const mult = spoke % 2 === 0 ? 1.08 : 0.78;
        pos.setX(i, pos.getX(i) * mult);
        pos.setZ(i, pos.getZ(i) * mult);
      }
    }
    geo.computeVertexNormals();
    const tierMat = new THREE.MeshStandardMaterial({
      color: tierColors[k],
      roughness: 0.82,
      metalness: 0.02,
      flatShading: true,
    });
    const tier = new THREE.Mesh(geo, tierMat);
    tier.position.y = 1.36 + k * 0.49;
    tier.rotation.y = k * 0.42;
    tree.add(tier);
  }

  // Golden star topper (composite octahedron + crossed diamond flares)
  const starGroup = new THREE.Group();
  starGroup.position.set(0, 5.02, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: '#ffd766',
    emissive: new THREE.Color('#c99418'),
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.9,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), starMat);
  starGroup.add(core);
  const spikeV = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), starMat);
  spikeV.scale.set(0.6, 3.3, 0.6);
  starGroup.add(spikeV);
  const spikeH = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), starMat);
  spikeH.scale.set(3.2, 0.6, 0.6);
  starGroup.add(spikeH);
  tree.add(starGroup);

  // Twinkling fairy lights using InstancedMesh
  const lightCount = 58;
  const lightGeo = new THREE.SphereGeometry(0.068, 8, 6);
  const lightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: new THREE.Color('#ffefc4'),
    emissiveIntensity: 1.05,
    roughness: 0.2,
  });
  const fairyLightsMesh = new THREE.InstancedMesh(lightGeo, lightMat, lightCount);
  fairyLightsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const fairyLightData: Array<{ angle: number; y: number; r: number; color: THREE.Color }> = [];
  const tempObj = new THREE.Object3D();
  for (let i = 0; i < lightCount; i++) {
    const t = i / lightCount;
    const angle = i * 1.92;
    const y = 1.08 + t * 3.42;
    const r = 1.76 * (1 - t) + 0.28;
    const color = new THREE.Color().setHSL(((i * 47) % 360) / 360, 0.92, 0.68);
    fairyLightsMesh.setColorAt(i, color);
    tempObj.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    tempObj.updateMatrix();
    fairyLightsMesh.setMatrixAt(i, tempObj.matrix);
    fairyLightData.push({ angle, y, r, color });
  }
  fairyLightsMesh.computeBoundingSphere();
  tree.add(fairyLightsMesh);

  addShadows(tree, true, true);
  return { treeGroup: tree, starGroup, fairyLightsMesh, fairyLightData };
}

export function buildProceduralRoom(textures: RoomTextureSet): BuiltRoomRefs {
  const root = new THREE.Group();
  root.name = 'RoomRoot';

  // Thick isometric diorama base slab
  const slabMat = new THREE.MeshStandardMaterial({ color: '#613c2a', roughness: 0.88, metalness: 0.04 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(10.36, 0.52, 10.36), slabMat);
  slab.position.set(0, -0.26, 0);
  slab.receiveShadow = true;
  slab.castShadow = true;
  root.add(slab);

  // Textured wood plank floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.woodFloor,
    bumpMap: textures.woodBump,
    bumpScale: 0.03,
    roughness: 0.72,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.04, 10.0), floorMat);
  floor.position.set(0, -0.01, 0);
  floor.receiveShadow = true;
  root.add(floor);

  // Two crimson woven rugs anchoring the writing desk under the window and the sofa along the wall
  const rugMainMat = new THREE.MeshStandardMaterial({
    map: textures.rugMain,
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rugMain = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 2.5), rugMainMat);
  rugMain.position.set(1.65, 0.025, -3.35);
  rugMain.receiveShadow = true;
  root.add(rugMain);

  const rugSmallMat = new THREE.MeshStandardMaterial({
    map: textures.rugSmall,
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rugSmall = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.03, 2.4), rugSmallMat);
  rugSmall.position.set(0, 0.025, 3.25);
  rugSmall.receiveShadow = true;
  root.add(rugSmall);

  // Walls shared materials
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallPlaster,
    roughness: 0.88,
    metalness: 0.02,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#e2d8c7', roughness: 0.72, metalness: 0.03 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#1b313c', roughness: 0.9, metalness: 0 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#e2b64d', roughness: 0.28, metalness: 0.88 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6b452e', roughness: 0.68, metalness: 0.05 });

  const garlandBulbs: GarlandBulbRef[] = [];
  const walls = [0, 1, 2, 3].map((i) => {
    const w = createWallGroup(i, wallMat, trimMat, capMat);
    const { group: g, bulbs } = buildWallGarland(i);
    w.add(g);
    garlandBulbs.push(...bulbs);
    root.add(w);
    return w;
  });

  // WALL 0 (Back-Right in default view): Window with curtains + Snowflakes + Winter painting
  const winGroup = new THREE.Group();
  winGroup.name = ROOM_MODEL_CONFIG.nodes.window;
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(2.86, 2.46, 0.14), trimMat);
  winFrame.position.set(1.65, 2.55, -4.95);
  winGroup.add(winFrame);

  const skyMat = new THREE.MeshStandardMaterial({
    color: '#5aa9ee',
    emissive: new THREE.Color('#5aa9ee'),
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });
  const skyMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.12, 0.06), skyMat);
  skyMesh.name = ROOM_MODEL_CONFIG.nodes.windowSky;
  skyMesh.position.set(1.65, 2.55, -4.87);
  winGroup.add(skyMesh);

  const orbMat = new THREE.MeshStandardMaterial({
    color: '#fff4a8',
    emissive: new THREE.Color('#fff4a8'),
    emissiveIntensity: 0.9,
  });
  const orbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), orbMat);
  orbMesh.position.set(2.35, 3.08, -4.8);
  winGroup.add(orbMesh);

  const snowGeo = new THREE.SphereGeometry(0.032, 6, 5);
  const snowMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const snowflakes: THREE.Mesh[] = Array.from({ length: 65 }, (_, i) => {
    const flake = new THREE.Mesh(snowGeo, snowMat);
    flake.position.set(
      0.48 + ((i * 73) % 234) / 100,
      1.56 + ((i * 41) % 196) / 100,
      -4.78,
    );
    flake.userData.speed = 0.004 + (i % 5) * 0.0014;
    winGroup.add(flake);
    return flake;
  });

  // Santa's flying sleigh & 2 reindeer across the window sky (shown on wish claim!)
  const sleighGroup = new THREE.Group();
  sleighGroup.name = 'Window_Sleigh';
  sleighGroup.visible = false;
  sleighGroup.position.set(0.3, 2.86, -4.81);
  const sleighRed = new THREE.MeshStandardMaterial({ color: '#c42e3d', roughness: 0.5 });
  const sleighGold = new THREE.MeshStandardMaterial({ color: '#f2ca52', roughness: 0.3, metalness: 0.7 });
  const deerBrown = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.85 });
  const whiteTrim = new THREE.MeshStandardMaterial({ color: '#f7f2ea', roughness: 0.9 });
  const darkRope = new THREE.MeshStandardMaterial({ color: '#422c1b', roughness: 0.9 });

  // Sleigh body & curved golden runner
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.12), sleighRed);
  sBody.position.set(-0.28, 0, 0);
  sleighGroup.add(sBody);
  const sBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.12), sleighRed);
  sBack.position.set(-0.46, 0.08, 0);
  sBack.rotation.z = 0.22;
  sleighGroup.add(sBack);
  const sRunner = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.032, 0.08), sleighGold);
  sRunner.position.set(-0.27, -0.1, 0);
  sleighGroup.add(sRunner);
  // Tiny Santa sitting in sleigh
  const sSantaTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 8), sleighRed);
  sSantaTorso.position.set(-0.31, 0.14, 0);
  sleighGroup.add(sSantaTorso);
  const sSantaHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#f2ccb0', roughness: 0.7 }),
  );
  sSantaHead.position.set(-0.31, 0.26, 0);
  sleighGroup.add(sSantaHead);
  const sSantaHat = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.11, 8), sleighRed);
  sSantaHat.position.set(-0.33, 0.34, 0);
  sSantaHat.rotation.z = 0.25;
  sleighGroup.add(sSantaHat);
  const sSack = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#a87d4c', roughness: 0.9 }),
  );
  sSack.position.set(-0.17, 0.12, 0);
  sleighGroup.add(sSack);

  // Reins rope connecting sleigh to reindeer
  const reins = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.015, 0.015), darkRope);
  reins.position.set(0.18, 0.04, 0);
  sleighGroup.add(reins);

  // 2 cute reindeer pulling right (+X)
  [0.24, 0.56].forEach((dx, idx) => {
    const deer = new THREE.Group();
    deer.position.set(dx, idx === 1 ? 0.03 : 0, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.09), deerBrown);
    deer.add(body);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.06), deerBrown);
    neck.position.set(0.09, 0.09, 0);
    neck.rotation.z = -0.2;
    deer.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.065, 0.06), deerBrown);
    head.position.set(0.13, 0.15, 0);
    deer.add(head);
    const antler = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.08), whiteTrim);
    antler.position.set(0.1, 0.21, 0);
    deer.add(antler);
    // Front lead reindeer Rudolph gets a glowing red nose!
    if (idx === 1) {
      const nose = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 8, 8),
        new THREE.MeshStandardMaterial({
          color: '#ff2b3a',
          emissive: new THREE.Color('#ff1e2f'),
          emissiveIntensity: 1.8,
        }),
      );
      nose.position.set(0.19, 0.145, 0);
      deer.add(nose);
    }
    sleighGroup.add(deer);
  });
  winGroup.add(sleighGroup);

  // Window mullions
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.12, 0.08), trimMat);
  mullionV.position.set(1.65, 2.55, -4.74);
  winGroup.add(mullionV);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.08), trimMat);
  mullionH.position.set(1.65, 2.55, -4.74);
  winGroup.add(mullionH);

  // Curtain rod & pleated crimson curtains
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.9, 10), brassMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(1.65, 3.92, -4.72);
  winGroup.add(rod);

  const curtainMat = new THREE.MeshStandardMaterial({ color: '#8e2d29', roughness: 0.9, metalness: 0 });
  [-0.08, 3.38].forEach((cx) => {
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.98, 0.24), curtainMat);
    drape.position.set(cx, 2.42, -4.74);
    drape.castShadow = true;
    winGroup.add(drape);
    const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.96, 8), curtainMat);
    fold.position.set(cx + (cx < 1.65 ? 0.16 : -0.16), 2.42, -4.64);
    winGroup.add(fold);
  });

  setInteractive(winGroup, {
    id: 'window',
    label: 'Окно — сменить время суток',
    kind: 'window',
  });
  walls[0].add(winGroup);

  // Framed winter landscape painting on Wall 0 left side
  const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.32, 0.08), woodMat);
  frameOuter.position.set(-2.35, 2.7, -4.94);
  walls[0].add(frameOuter);
  const canvasArt = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 1.08, 0.09),
    new THREE.MeshStandardMaterial({ color: '#9ebad1', roughness: 0.75 }),
  );
  canvasArt.position.set(-2.35, 2.7, -4.93);
  walls[0].add(canvasArt);
  const hill = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.38, 0.1),
    new THREE.MeshStandardMaterial({ color: '#eef4f8', roughness: 0.85 }),
  );
  hill.position.set(-2.35, 2.35, -4.925);
  walls[0].add(hill);

  // WALL 1 (Back-Left in default view): Hinged White Panelled Exit Door + Peeking Santa + Twin Bookshelves
  const doorGroup = new THREE.Group();
  doorGroup.name = ROOM_MODEL_CONFIG.nodes.door;
  const doorCasingMat = new THREE.MeshStandardMaterial({ color: '#cfc3ae', roughness: 0.78 });
  const doorLeafMat = new THREE.MeshStandardMaterial({ color: '#dfd5c4', roughness: 0.72 });
  const panelMat = new THREE.MeshStandardMaterial({ color: '#bcae99', roughness: 0.82 });
  const panelInsetMat = new THREE.MeshStandardMaterial({ color: '#cfc2ad', roughness: 0.76 });

  const doorCasing = new THREE.Mesh(new THREE.BoxGeometry(2.22, 3.76, 0.12), doorCasingMat);
  doorCasing.position.set(-3.3, 1.88, -4.96);
  doorGroup.add(doorCasing);

  // Cozy warm dark hallway interior revealed when the door opens
  const hallway = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 3.52, 0.08),
    new THREE.MeshStandardMaterial({
      color: '#1b273b',
      emissive: new THREE.Color('#142033'),
      emissiveIntensity: 0.45,
      roughness: 0.95,
    }),
  );
  hallway.position.set(-3.3, 1.78, -4.935);
  doorGroup.add(hallway);

  // Cute 3D Дед Мороз peeking out when someone hangs a wish ornament!
  const santaPeeker = new THREE.Group();
  santaPeeker.visible = false;
  santaPeeker.position.set(-3.28, 0, -4.92);
  const santaRedMat = new THREE.MeshStandardMaterial({ color: '#d4303e', roughness: 0.76 });
  const santaWhiteMat = new THREE.MeshStandardMaterial({ color: '#f7f3ec', roughness: 0.9 });
  const santaSkinMat = new THREE.MeshStandardMaterial({ color: '#f2cbb0', roughness: 0.7 });
  const santaBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.18, 12), santaRedMat);
  santaBody.position.set(0, 1.25, 0);
  santaPeeker.add(santaBody);
  const santaTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.16, 0.56), santaWhiteMat);
  santaTrim.position.set(0, 1.25, 0.14);
  santaPeeker.add(santaTrim);
  const santaHead = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), santaSkinMat);
  santaHead.position.set(0, 2.08, 0.04);
  santaPeeker.add(santaHead);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 10), santaWhiteMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, 1.84, 0.2);
  santaPeeker.add(beard);
  [-0.085, 0.085].forEach((ex) => {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#1b1d26' }),
    );
    eye.position.set(ex, 2.13, 0.29);
    santaPeeker.add(eye);
  });
  const sBrim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.06, 8, 16), santaWhiteMat);
  sBrim.rotation.x = Math.PI / 2;
  sBrim.position.set(0, 2.24, 0.02);
  santaPeeker.add(sBrim);
  const sCone = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.48, 12), santaRedMat);
  sCone.position.set(-0.04, 2.48, -0.02);
  sCone.rotation.z = 0.2;
  santaPeeker.add(sCone);
  const sPom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), santaWhiteMat);
  sPom.position.set(-0.12, 2.7, -0.03);
  santaPeeker.add(sPom);

  // Waving right arm pivot
  const santaWaveArm = new THREE.Group();
  santaWaveArm.position.set(0.32, 1.68, 0.06);
  const waveSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.5, 8), santaRedMat);
  waveSleeve.position.set(0.16, 0.16, 0.06);
  waveSleeve.rotation.z = -0.8;
  santaWaveArm.add(waveSleeve);
  const waveMitten = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), santaWhiteMat);
  waveMitten.position.set(0.34, 0.34, 0.08);
  santaWaveArm.add(waveMitten);
  santaPeeker.add(santaWaveArm);
  doorGroup.add(santaPeeker);

  // Hinged door leaf pivot along the left edge (x = -4.27) so it swings open smoothly
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-4.27, 0, -4.91);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.94, 3.58, 0.13), doorLeafMat);
  doorFrame.position.set(0.97, 1.79, 0);
  doorPivot.add(doorFrame);
  [1.02, 2.54].forEach((py) => {
    const pBorder = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.14, 0.04), panelMat);
    pBorder.position.set(0.97, py, 0.06);
    doorPivot.add(pBorder);
    const pInner = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.92, 0.05), panelInsetMat);
    pInner.position.set(0.97, py, 0.068);
    doorPivot.add(pInner);
  });
  const doorKnob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), brassMat);
  doorKnob.position.set(1.69, 1.76, 0.15);
  doorPivot.add(doorKnob);
  doorGroup.add(doorPivot);

  addShadows(doorGroup, true, true);
  setInteractive(doorGroup, {
    id: 'door',
    label: 'Дверь — выход или смена семьи',
    kind: 'door',
  });
  walls[1].add(doorGroup);

  // Twin tall bookshelves alongside Wall 1 (just like the screenshot!)
  walls[1].add(buildBookshelf(-0.25, -4.72, trimMat, brassMat, true));
  walls[1].add(buildBookshelf(2.05, -4.72, trimMat, brassMat, false));

  // Decorative wall frames on Wall 2 & Wall 3 so rotating 360° stays cohesive
  const wreath = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.14, 10, 22),
    new THREE.MeshStandardMaterial({ color: '#1e6e46', roughness: 0.85 }),
  );
  wreath.position.set(0, 2.75, -4.9);
  walls[2].add(wreath);
  const bow = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.24, 0.12),
    new THREE.MeshStandardMaterial({ color: '#c93a4b', roughness: 0.7 }),
  );
  bow.position.set(0, 3.28, -4.82);
  walls[2].add(bow);

  const wallShelf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.4), woodMat);
  wallShelf.position.set(0, 2.35, -4.8);
  walls[3].add(wallShelf);
  for (let i = 0; i < 6; i++) {
    const miniBook = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.46 + (i % 2) * 0.12, 0.28),
      new THREE.MeshStandardMaterial({ color: ['#b23b3b', '#2f8f6b', '#d9a441'][i % 3], roughness: 0.78 }),
    );
    miniBook.position.set(-0.85 + i * 0.34, 2.64, -4.8);
    walls[3].add(miniBook);
  }

  // Floor furniture
  const coatRack = buildCoatRack(woodMat, brassMat);
  coatRack.position.set(4.08, 0, -4.08);
  root.add(coatRack);

  // Sofa flush against Wall_2 (centered beneath the wreath, facing the tree)
  const sofa = buildSofa();
  sofa.position.set(0, 0, 4.32);
  sofa.rotation.y = Math.PI;
  root.add(sofa);

  // Classic Floor Lamp right beside the sofa on the Wall_3 side (NO door side!)
  const floorLamp = buildFloorLamp(woodMat, brassMat);
  floorLamp.group.position.set(1.92, 0, 4.24);
  root.add(floorLamp.group);

  // Interactive Writing Desk flush against Wall_0 directly under the window
  const { group: deskGroup, paperHighlight: deskHighlight } = buildWritingDesk(textures);
  deskGroup.position.set(1.65, 0, -4.32);
  deskGroup.rotation.y = 0;
  root.add(deskGroup);

  // Center Hero: Christmas Tree with star & twinkling lights
  const { treeGroup, starGroup, fairyLightsMesh, fairyLightData } = buildChristmasTree();
  treeGroup.position.set(-0.35, 0, -0.55);
  root.add(treeGroup);

  // Soft contact shadow under tree
  const treeShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 4.4),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  treeShadow.rotation.x = -Math.PI / 2;
  treeShadow.position.set(-0.35, 0.012, -0.55);
  root.add(treeShadow);

  const ornamentsGroup = new THREE.Group();
  ornamentsGroup.name = ROOM_MODEL_CONFIG.nodes.ornamentsAnchor;
  treeGroup.add(ornamentsGroup);

  const giftsGroup = new THREE.Group();
  giftsGroup.name = ROOM_MODEL_CONFIG.nodes.giftsAnchor;
  giftsGroup.position.set(-0.35, 0, -0.55);
  root.add(giftsGroup);

  return {
    root,
    walls,
    skyMesh,
    orbMesh,
    snowflakes,
    treeGroup,
    starGroup,
    fairyLightsMesh,
    fairyLightData,
    ornamentsGroup,
    giftsGroup,
    deskHighlight,
    doorGroup,
    windowGroup: winGroup,
    deskGroup,
    floorLampLight: floorLamp.light,
    floorLampShade: floorLamp.shade,
    floorLampBulb: floorLamp.bulb,
    garlandBulbs,
    doorPivot,
    santaPeeker,
    santaWaveArm,
    sleighGroup,
    isCustomGlb: false,
  };
}

export async function tryLoadBlenderRoom(
  url: string,
  textures: RoomTextureSet,
): Promise<BuiltRoomRefs> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  addShadows(root, true, true);

  const walls = ROOM_MODEL_CONFIG.nodes.walls
    .map((name) => root.getObjectByName(name))
    .filter((o): o is THREE.Object3D => Boolean(o));

  const deskGroup = root.getObjectByName(ROOM_MODEL_CONFIG.nodes.desk) ?? null;
  if (deskGroup) {
    setInteractive(deskGroup, {
      id: 'desk',
      label: 'Письменный стол — написать письмо Деду Морозу',
      kind: 'desk',
    });
  }

  const windowGroup = root.getObjectByName(ROOM_MODEL_CONFIG.nodes.window) ?? null;
  if (windowGroup) {
    setInteractive(windowGroup, {
      id: 'window',
      label: 'Окно — сменить время суток',
      kind: 'window',
    });
  }

  const skyObj = root.getObjectByName(ROOM_MODEL_CONFIG.nodes.windowSky);
  const skyMesh = skyObj && (skyObj as THREE.Mesh).isMesh ? (skyObj as THREE.Mesh) : null;

  const doorGroup = root.getObjectByName(ROOM_MODEL_CONFIG.nodes.door) ?? null;
  if (doorGroup) {
    setInteractive(doorGroup, {
      id: 'door',
      label: 'Дверь — выход или смена семьи',
      kind: 'door',
    });
  }

  let treeGroup = root.getObjectByName(ROOM_MODEL_CONFIG.nodes.treeAnchor) as THREE.Group | undefined;
  if (!treeGroup) {
    const fallback = buildChristmasTree();
    treeGroup = fallback.treeGroup;
    root.add(treeGroup);
  }

  let ornamentsGroup = root.getObjectByName(ROOM_MODEL_CONFIG.nodes.ornamentsAnchor) as
    | THREE.Group
    | undefined;
  if (!ornamentsGroup) {
    ornamentsGroup = new THREE.Group();
    treeGroup.add(ornamentsGroup);
  }

  let giftsGroup = root.getObjectByName(ROOM_MODEL_CONFIG.nodes.giftsAnchor) as THREE.Group | undefined;
  if (!giftsGroup) {
    giftsGroup = new THREE.Group();
    giftsGroup.position.copy(treeGroup.position);
    root.add(giftsGroup);
  }

  // Fallback shadow texture reference retained to satisfy signature cleanly
  void textures;

  return {
    root,
    walls,
    skyMesh,
    orbMesh: null,
    snowflakes: [],
    treeGroup,
    starGroup: null,
    fairyLightsMesh: null,
    fairyLightData: [],
    ornamentsGroup,
    giftsGroup,
    deskHighlight: null,
    doorGroup,
    windowGroup,
    deskGroup,
    floorLampLight: null,
    floorLampShade: null,
    floorLampBulb: null,
    garlandBulbs: [],
    doorPivot: null,
    santaPeeker: null,
    santaWaveArm: null,
    sleighGroup: null,
    isCustomGlb: true,
  };
}

export function populateOrnamentsAndGifts(
  refs: BuiltRoomRefs,
  wishes: Array<{ id: string; ownerUid: string; ownerName: string; isClaimed: boolean; colorIndex: number }>,
  currentUid: string | null,
  revealed: boolean,
): void {
  // Dispose previous dynamic textures/geometries cleanly
  refs.ornamentsGroup.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material & { map?: THREE.Texture | null };
    if (mat && mat.map) mat.map.dispose();
    if (mat && mat.dispose) mat.dispose();
  });
  refs.ornamentsGroup.clear();

  refs.giftsGroup.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material;
    if (mat && mat.dispose) mat.dispose();
  });
  refs.giftsGroup.clear();

  const goldCapMat = new THREE.MeshStandardMaterial({ color: '#f2ca52', roughness: 0.25, metalness: 0.9 });
  let giftIdx = 0;

  wishes.forEach((wish, i) => {
    const isMine = currentUid !== null && wish.ownerUid === currentUid;
    // Confirmed behavior: claimed wishes STAY on the tree and change color to frosty silver-blue!
    const baubleColor = wish.isClaimed
      ? '#7ba8e3'
      : isMine
        ? '#ffd666'
        : '#e3485c';

    const hFrac = ((i * 0.618 + 0.12) % 1) * 0.78;
    const angle = i * 2.38;
    const r = 1.84 * (1 - hFrac) + 0.36;
    const y = 1.24 + hFrac * 3.0;
    const bx = Math.cos(angle) * r;
    const bz = Math.sin(angle) * r;

    const ornament = new THREE.Group();
    ornament.position.set(bx, y, bz);

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.185, 18, 14),
      new THREE.MeshStandardMaterial({
        color: baubleColor,
        roughness: wish.isClaimed ? 0.18 : 0.26,
        metalness: wish.isClaimed ? 0.78 : 0.45,
        emissive: new THREE.Color(baubleColor),
        emissiveIntensity: wish.isClaimed ? 0.28 : isMine ? 0.22 : 0.1,
      }),
    );
    ball.castShadow = true;
    ornament.add(ball);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.08, 10), goldCapMat);
    cap.position.y = 0.19;
    ornament.add(cap);

    // Name tag sprite slightly outward from the bauble
    const tagTex = createNameTagTexture(wish.ownerName, isMine, wish.isClaimed);
    const tag = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false }),
    );
    tag.scale.set(1.24, 0.33, 1);
    tag.position.set(Math.cos(angle) * 0.12, -0.31, Math.sin(angle) * 0.12);
    tag.renderOrder = 10;
    ornament.add(tag);

    setInteractive(ornament, {
      id: `wish_${wish.id}`,
      label: wish.isClaimed
        ? `${wish.ownerName} — подарок уже готов`
        : `${wish.ownerName} — открыть желание`,
      kind: 'wish',
      wishId: wish.id,
    });
    refs.ornamentsGroup.add(ornament);

    // Simultaneously place a wrapped gift box under the tree when claimed!
    if (wish.isClaimed) {
      const palette = GIFT_PALETTES[wish.colorIndex % GIFT_PALETTES.length];
      const gAngle = giftIdx * 1.18 + 0.35;
      const gRadius = 1.65 + (giftIdx % 3) * 0.38;
      const boxGroup = new THREE.Group();
      boxGroup.position.set(Math.cos(gAngle) * gRadius, 0, Math.sin(gAngle) * gRadius);
      boxGroup.rotation.y = gAngle + 0.4;

      const boxMat = new THREE.MeshStandardMaterial({
        color: palette.box,
        roughness: 0.56,
        metalness: 0.08,
      });
      const ribMat = new THREE.MeshStandardMaterial({
        color: palette.ribbon,
        roughness: 0.4,
        metalness: 0.25,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.56), boxMat);
      body.position.y = 0.23;
      boxGroup.add(body);

      const ribX = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.47, 0.11), ribMat);
      ribX.position.y = 0.23;
      boxGroup.add(ribX);

      const ribZ = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.47, 0.58), ribMat);
      ribZ.position.y = 0.23;
      boxGroup.add(ribZ);

      const lidGroup = new THREE.Group();
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.11, 0.62), boxMat);
      lidGroup.add(lid);
      const bowA = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.032, 8, 14), ribMat);
      bowA.position.set(-0.07, 0.09, 0);
      bowA.rotation.y = 0.3;
      lidGroup.add(bowA);
      const bowB = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.032, 8, 14), ribMat);
      bowB.position.set(0.07, 0.09, 0);
      bowB.rotation.y = -0.3;
      lidGroup.add(bowB);

      if (revealed) {
        lidGroup.position.set(0.24, 0.58, 0);
        lidGroup.rotation.z = -0.58;
      } else {
        lidGroup.position.set(0, 0.48, 0);
      }
      boxGroup.add(lidGroup);

      addShadows(boxGroup, true, true);
      setInteractive(boxGroup, {
        id: `gift_${wish.id}`,
        label: revealed
          ? `Подарок для ${wish.ownerName} — открыть`
          : `Подарок для ${wish.ownerName} — тайна до 1 января`,
        kind: 'gift',
        wishId: wish.id,
      });
      refs.giftsGroup.add(boxGroup);
      giftIdx += 1;
    }
  });
}
