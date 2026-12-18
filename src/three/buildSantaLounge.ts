import * as THREE from 'three';
import {
  buildFloorLamp,
  buildWallGarland,
  createWallGroup,
  type GarlandBulbRef,
  type InteractiveTarget,
} from './buildRoom';
import { createNameTagTexture, type RoomTextureSet } from './textures';
import type { SantaPlayerRecord } from '../types/wishlist';

export interface SeatSlot {
  index: number;
  position: THREE.Vector3;
  facingY: number;
  sofaIndex: number;
}

export interface BuiltSantaLoungeRefs {
  root: THREE.Group;
  walls: THREE.Object3D[];
  skyMesh: THREE.Mesh | null;
  orbMesh: THREE.Mesh | null;
  snowflakes: THREE.Mesh[];
  floorLampLight: THREE.PointLight | null;
  floorLampShade: THREE.Mesh | null;
  floorLampBulb: THREE.Mesh | null;
  garlandBulbs: GarlandBulbRef[];
  candleLight: THREE.PointLight | null;
  cardDeckGroup: THREE.Group;
  seatsGroup: THREE.Group;
  charactersGroup: THREE.Group;
  seatSlots: SeatSlot[];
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

function buildLoungeSofa(lowBack = false): THREE.Group {
  const sofa = new THREE.Group();
  const leatherMat = new THREE.MeshStandardMaterial({
    color: lowBack ? '#6e4d3a' : '#875736',
    roughness: 0.68,
    metalness: 0.04,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#472c1a',
    roughness: 0.78,
    metalness: 0.04,
  });
  const cushionMat = new THREE.MeshStandardMaterial({
    color: '#dfd2b8',
    roughness: 0.9,
    metalness: 0,
  });
  const pillowMatA = new THREE.MeshStandardMaterial({
    color: '#b83f44',
    roughness: 0.88,
    metalness: 0,
  });
  const pillowMatB = new THREE.MeshStandardMaterial({
    color: '#2e7556',
    roughness: 0.88,
    metalness: 0,
  });

  // 4 short wooden legs + mid support legs
  [-2.08, 0, 2.08].forEach((lx) => {
    [-0.44, 0.44].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.22, 8), darkWoodMat);
      leg.position.set(lx, 0.11, lz);
      sofa.add(leg);
    });
  });

  // Base deck
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.64, 0.34, 1.08), leatherMat);
  base.position.set(0, 0.39, 0);
  sofa.add(base);

  // Backrest (lower profile on the front-right sofa so seated characters read clearly)
  const backH = lowBack ? 0.56 : 0.96;
  const back = new THREE.Mesh(new THREE.BoxGeometry(4.64, backH, 0.28), leatherMat);
  back.position.set(0, 0.44 + backH / 2, -0.42);
  sofa.add(back);

  // Armrests
  [-2.2, 2.2].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, lowBack ? 0.5 : 0.6, 1.08), leatherMat);
    arm.position.set(ax, 0.66, 0);
    sofa.add(arm);
  });

  // 4 plush seat cushions
  [-1.58, -0.53, 0.53, 1.58].forEach((cx) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.8), cushionMat);
    seat.position.set(cx, 0.64, 0.08);
    sofa.add(seat);
  });

  // Decorative end pillows
  const pillowL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.14), pillowMatA);
  pillowL.position.set(-1.92, 0.88, -0.14);
  pillowL.rotation.set(-0.2, 0.55, 0.12);
  sofa.add(pillowL);

  const pillowR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.14), pillowMatB);
  pillowR.position.set(1.92, 0.88, -0.14);
  pillowR.rotation.set(-0.2, -0.55, -0.12);
  sofa.add(pillowR);

  addShadows(sofa, true, true);
  return sofa;
}

function buildCoffeeTableAndCards(): {
  table: THREE.Group;
  cardDeck: THREE.Group;
  candleLight: THREE.PointLight;
} {
  const table = new THREE.Group();
  const woodDark = new THREE.MeshStandardMaterial({ color: '#4d3221', roughness: 0.62, metalness: 0.05 });
  const woodTop = new THREE.MeshStandardMaterial({ color: '#6b4730', roughness: 0.56, metalness: 0.04 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#e2b64d', roughness: 0.3, metalness: 0.85 });

  // 4 tapered legs
  [
    [-0.98, -0.58],
    [0.98, -0.58],
    [-0.98, 0.58],
    [0.98, 0.58],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.036, 0.5, 8), woodDark);
    leg.position.set(lx, 0.25, lz);
    table.add(leg);
  });

  // Tabletop
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.1, 1.48), woodTop);
  top.position.set(0, 0.54, 0);
  table.add(top);

  // Decorative runner cloth
  const runner = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.015, 0.58),
    new THREE.MeshStandardMaterial({ color: '#9c2d38', roughness: 0.92 }),
  );
  runner.position.set(0, 0.596, 0);
  table.add(runner);

  // Deck of Secret Santa wish cards in the center (clickable!)
  const cardDeck = new THREE.Group();
  cardDeck.position.set(0, 0.61, 0);
  const cardBackMat = new THREE.MeshStandardMaterial({ color: '#d43f53', roughness: 0.52 });
  const cardPaperMat = new THREE.MeshStandardMaterial({ color: '#fff4de', roughness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.02, 0.58),
      i === 5 ? cardBackMat : cardPaperMat,
    );
    card.position.set((i % 2 === 0 ? -0.01 : 0.01), i * 0.021, 0);
    card.rotation.y = (i - 2.5) * 0.04;
    cardDeck.add(card);
  }
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 14), brassMat);
  seal.position.set(0, 0.125, 0);
  cardDeck.add(seal);
  table.add(cardDeck);

  // Cozy cocoa mugs
  const mugMatA = new THREE.MeshStandardMaterial({ color: '#e6dcc8', roughness: 0.45 });
  const mugMatB = new THREE.MeshStandardMaterial({ color: '#2f6e55', roughness: 0.45 });
  const cocoaMat = new THREE.MeshStandardMaterial({ color: '#452818', roughness: 0.3 });
  [
    { x: -0.72, z: -0.26, mat: mugMatA },
    { x: 0.68, z: 0.28, mat: mugMatB },
  ].forEach(({ x, z, mat }) => {
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.16, 12), mat);
    mug.position.set(x, 0.67, z);
    table.add(mug);
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.02, 12), cocoaMat);
    liquid.position.set(x, 0.745, z);
    table.add(liquid);
  });

  // Glowing centerpiece candle
  const candleHolder = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 12), brassMat);
  candleHolder.position.set(-0.62, 0.62, 0.32);
  table.add(candleHolder);
  const wax = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.08, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: '#f7ebd2', roughness: 0.72 }),
  );
  wax.position.set(-0.62, 0.75, 0.32);
  table.add(wax);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.038, 0.11, 8),
    new THREE.MeshStandardMaterial({
      color: '#ffdf7a',
      emissive: new THREE.Color('#ffaa33'),
      emissiveIntensity: 1.6,
    }),
  );
  flame.position.set(-0.62, 0.91, 0.32);
  table.add(flame);

  const candleLight = new THREE.PointLight('#ffbd6b', 3.4, 6.2, 1.55);
  candleLight.position.set(-0.62, 1.04, 0.32);
  table.add(candleLight);

  addShadows(table, true, true);
  setInteractive(cardDeck, {
    id: 'santa_cards',
    label: 'Колода карточек Тайного Санты',
    kind: 'desk',
  });

  return { table, cardDeck, candleLight };
}

function buildSeatedCharacter(
  player: SantaPlayerRecord,
  isMine: boolean,
  gameStarted: boolean,
): THREE.Group {
  const char = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: '#f2ccb0', roughness: 0.68, metalness: 0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: player.shirtColor, roughness: 0.82, metalness: 0 });
  const hatMat = new THREE.MeshStandardMaterial({ color: player.hatColor, roughness: 0.86, metalness: 0 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#2b3446', roughness: 0.88, metalness: 0 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.75, metalness: 0 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.9, metalness: 0 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1d26', roughness: 0.3 });
  const blushMat = new THREE.MeshStandardMaterial({ color: '#e59595', roughness: 0.9 });

  // Pelvis / seated base resting directly on cushion (y = 0 is cushion top!)
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.34), pantsMat);
  pelvis.position.set(0, 0.09, -0.02);
  char.add(pelvis);

  // Two thighs extending forward (+Z) + dangling lower legs + cozy boots
  [-0.125, 0.125].forEach((lx) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.14, 0.36), pantsMat);
    thigh.position.set(lx, 0.09, 0.22);
    char.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.38, 10), pantsMat);
    shin.position.set(lx, -0.14, 0.36);
    char.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.2), bootMat);
    boot.position.set(lx, -0.34, 0.41);
    char.add(boot);
  });

  // Cozy sweater torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.56, 12), shirtMat);
  torso.position.set(0, 0.44, -0.02);
  char.add(torso);

  // White knitted scarf collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.045, 8, 16), whiteMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.72, -0.01);
  char.add(collar);

  // Arms gently resting forward on lap (or holding wish card when game started!)
  [-0.25, 0.25].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.38, 8), shirtMat);
    arm.position.set(ax, 0.46, 0.1);
    arm.rotation.x = gameStarted ? -0.95 : -0.65;
    arm.rotation.z = ax < 0 ? 0.24 : -0.24;
    char.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), skinMat);
    hand.position.set(ax * 0.72, gameStarted ? 0.34 : 0.3, gameStarted ? 0.29 : 0.25);
    char.add(hand);
  });

  // When game started, each character holds a mini festive Secret Santa card in front!
  if (gameStarted) {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.26, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#e4475b',
        emissive: new THREE.Color('#6b1724'),
        emissiveIntensity: 0.22,
        roughness: 0.48,
      }),
    );
    card.position.set(0, 0.38, 0.34);
    card.rotation.x = -0.35;
    char.add(card);
  }

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), skinMat);
  head.position.set(0, 0.94, 0.0);
  char.add(head);

  // Eyes & rosy cheeks facing +Z
  [-0.075, 0.075].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), eyeMat);
    eye.position.set(ex, 0.96, 0.2);
    char.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), blushMat);
    cheek.position.set(ex * 1.65, 0.9, 0.175);
    cheek.scale.set(1.2, 0.65, 0.4);
    char.add(cheek);
  });

  // Cute knitted Santa hat with fluffy brim & pom-pom
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.048, 8, 18), whiteMat);
  brim.rotation.x = Math.PI / 2;
  brim.position.set(0, 1.07, 0);
  char.add(brim);

  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.36, 14), hatMat);
  hatCone.position.set(0, 1.24, -0.02);
  hatCone.rotation.x = -0.18;
  char.add(hatCone);

  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), whiteMat);
  pom.position.set(0, 1.41, -0.07);
  char.add(pom);

  // Crisp hovering name tag sprite right above character's hat
  const tagTex = createNameTagTexture(player.displayName, isMine, gameStarted);
  const tag = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false }),
  );
  tag.scale.set(1.42, 0.38, 1);
  tag.position.set(0, 1.78, 0);
  tag.renderOrder = 12;
  char.add(tag);

  addShadows(char, true, true);
  return char;
}

export function buildSantaLoungeRoom(textures: RoomTextureSet): BuiltSantaLoungeRefs {
  const root = new THREE.Group();
  root.name = 'SantaLoungeRoot';

  // Thick isometric diorama slab
  const slabMat = new THREE.MeshStandardMaterial({ color: '#613c2a', roughness: 0.88, metalness: 0.04 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(10.36, 0.52, 10.36), slabMat);
  slab.position.set(0, -0.26, 0);
  slab.receiveShadow = true;
  slab.castShadow = true;
  root.add(slab);

  // Wood plank floor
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

  // Large cozy center rug anchoring all 3 sofas and coffee table
  const rugMat = new THREE.MeshStandardMaterial({
    map: textures.rugMain,
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.03, 5.8), rugMat);
  rug.position.set(0, 0.025, 0);
  rug.receiveShadow = true;
  root.add(rug);

  // Shared materials matching main room palette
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

  // WALL 0: Cozy Window centered above Sofa 0 + snow
  const winGroup = new THREE.Group();
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.32, 0.14), trimMat);
  winFrame.position.set(0, 2.75, -4.95);
  winGroup.add(winFrame);

  const skyMat = new THREE.MeshStandardMaterial({
    color: '#5aa9ee',
    emissive: new THREE.Color('#5aa9ee'),
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });
  const skyMesh = new THREE.Mesh(new THREE.BoxGeometry(2.84, 1.98, 0.06), skyMat);
  skyMesh.position.set(0, 2.75, -4.87);
  winGroup.add(skyMesh);

  const orbMat = new THREE.MeshStandardMaterial({
    color: '#fff4a8',
    emissive: new THREE.Color('#fff4a8'),
    emissiveIntensity: 0.9,
  });
  const orbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), orbMat);
  orbMesh.position.set(0.82, 3.25, -4.8);
  winGroup.add(orbMesh);

  const snowGeo = new THREE.SphereGeometry(0.032, 6, 5);
  const snowMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const snowflakes: THREE.Mesh[] = Array.from({ length: 65 }, (_, i) => {
    const flake = new THREE.Mesh(snowGeo, snowMat);
    flake.position.set(
      -1.25 + ((i * 73) % 250) / 100,
      1.82 + ((i * 41) % 184) / 100,
      -4.78,
    );
    flake.userData.speed = 0.004 + (i % 5) * 0.0014;
    winGroup.add(flake);
    return flake;
  });

  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.98, 0.08), trimMat);
  mullionV.position.set(0, 2.75, -4.74);
  winGroup.add(mullionV);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.08, 0.08), trimMat);
  mullionH.position.set(0, 2.75, -4.74);
  winGroup.add(mullionH);

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.2, 10), brassMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 4.02, -4.72);
  winGroup.add(rod);

  const curtainMat = new THREE.MeshStandardMaterial({ color: '#8e2d29', roughness: 0.9, metalness: 0 });
  [-1.92, 1.92].forEach((cx) => {
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.86, 0.24), curtainMat);
    drape.position.set(cx, 2.58, -4.74);
    drape.castShadow = true;
    winGroup.add(drape);
    const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.84, 8), curtainMat);
    fold.position.set(cx + (cx < 0 ? 0.16 : -0.16), 2.58, -4.64);
    winGroup.add(fold);
  });

  setInteractive(winGroup, {
    id: 'santa_window',
    label: 'Окно — сменить время суток',
    kind: 'window',
  });
  walls[0].add(winGroup);

  // WALL 1: Festive wreath + framed winter painting centered cleanly above Sofa 1
  const wreath = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.15, 10, 24),
    new THREE.MeshStandardMaterial({ color: '#1e6e46', roughness: 0.85 }),
  );
  wreath.position.set(0, 2.95, -4.9);
  walls[1].add(wreath);
  const bow = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.26, 0.12),
    new THREE.MeshStandardMaterial({ color: '#c93a4b', roughness: 0.7 }),
  );
  bow.position.set(0, 3.55, -4.82);
  walls[1].add(bow);

  // WALL 2 & WALL 3 subtle cozy paintings so 360 rotation stays warm
  [walls[2], walls[3]].forEach((w) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.24, 0.08), woodMat);
    frame.position.set(0, 2.85, -4.94);
    w.add(frame);
    const art = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 1.0, 0.09),
      new THREE.MeshStandardMaterial({ color: '#8da9c4', roughness: 0.78 }),
    );
    art.position.set(0, 2.85, -4.93);
    w.add(art);
  });

  // Floor lamp in back corner between Sofa 0 and Sofa 1 (warm focal glow!)
  const floorLamp = buildFloorLamp(woodMat, brassMat);
  floorLamp.group.position.set(-3.95, 0, -3.95);
  root.add(floorLamp.group);

  // Center Coffee Table with Secret Santa card deck
  const { table, cardDeck, candleLight } = buildCoffeeTableAndCards();
  table.position.set(0, 0, 0);
  root.add(table);

  // 3 U-shaped 4-seat sofas (12 seats total) facing the center table
  const sofaConfigs: Array<{ pos: [number, number, number]; rotY: number; lowBack: boolean }> = [
    { pos: [0, 0, -3.28], rotY: 0, lowBack: false },
    { pos: [-3.28, 0, 0], rotY: Math.PI / 2, lowBack: false },
    { pos: [3.28, 0, 0], rotY: -Math.PI / 2, lowBack: true },
  ];

  const seatSlots: SeatSlot[] = [];
  const localSeatXs = [-1.58, -0.53, 0.53, 1.58];
  sofaConfigs.forEach((cfg, sIdx) => {
    const sofa = buildLoungeSofa(cfg.lowBack);
    sofa.position.set(...cfg.pos);
    sofa.rotation.y = cfg.rotY;
    root.add(sofa);

    localSeatXs.forEach((lx) => {
      const worldPos = new THREE.Vector3(lx, 0.75, 0.08)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), cfg.rotY)
        .add(new THREE.Vector3(...cfg.pos));
      seatSlots.push({
        index: seatSlots.length,
        position: worldPos,
        facingY: cfg.rotY,
        sofaIndex: sIdx,
      });
    });
  });

  const seatsGroup = new THREE.Group();
  seatsGroup.name = 'SantaSeatMarkers';
  root.add(seatsGroup);

  const charactersGroup = new THREE.Group();
  charactersGroup.name = 'SantaCharacters';
  root.add(charactersGroup);

  return {
    root,
    walls,
    skyMesh,
    orbMesh,
    snowflakes,
    floorLampLight: floorLamp.light,
    floorLampShade: floorLamp.shade,
    floorLampBulb: floorLamp.bulb,
    garlandBulbs,
    candleLight,
    cardDeckGroup: cardDeck,
    seatsGroup,
    charactersGroup,
    seatSlots,
  };
}

export function populateSantaLounge(
  refs: BuiltSantaLoungeRefs,
  players: SantaPlayerRecord[],
  currentUid: string | null,
  gameStarted: boolean,
): void {
  // Dispose previous dynamic seat markers & characters cleanly
  [refs.seatsGroup, refs.charactersGroup].forEach((grp) => {
    grp.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material & { map?: THREE.Texture | null };
      if (mat && mat.map) mat.map.dispose();
      if (mat && mat.dispose) mat.dispose();
    });
    grp.clear();
  });

  const bySeat = new Map<number, SantaPlayerRecord>();
  players.forEach((p) => {
    if (!bySeat.has(p.seatIndex)) {
      bySeat.set(p.seatIndex, p);
    }
  });

  refs.seatSlots.forEach((slot) => {
    const occupant = bySeat.get(slot.index);
    if (occupant) {
      const isMine = currentUid !== null && occupant.uid === currentUid;
      const char = buildSeatedCharacter(occupant, isMine, gameStarted);
      char.position.copy(slot.position);
      char.rotation.y = slot.facingY;
      setInteractive(char, {
        id: `player_${occupant.uid}`,
        label: isMine
          ? `${occupant.displayName} (вы) — настроить место или карточку`
          : `${occupant.displayName} — участник Тайного Санты`,
        kind: 'wish',
        wishId: occupant.uid,
      });
      refs.charactersGroup.add(char);
    } else {
      // Subtle clickable cushion ring inviting a player to sit on this spot
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.27, 18),
        new THREE.MeshBasicMaterial({
          color: '#fff4d6',
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(slot.position.x, slot.position.y + 0.015, slot.position.z);
      setInteractive(ring, {
        id: `seat_${slot.index}`,
        label: `Свободное место №${slot.index + 1} — сесть сюда`,
        kind: 'gift',
        wishId: String(slot.index),
      });
      refs.seatsGroup.add(ring);
    }
  });
}
