import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BUILDING_LEVEL_KEYS,
  type TownBuildingId,
  type TownDecorId,
  type TownProfileRecord,
  type TownStateRecord,
} from '../types/town';
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_WISH_BODY_LENGTH,
  SANTA_MAX_SEATS,
  type SantaPlayerRecord,
  type WishClaimRecord,
  type WishRecord,
} from '../types/wishlist';
import {
  COSMETIC_ITEMS,
  DEFAULT_TOWN_STATE,
  FESTIVE_TASKS,
  makeDefaultTownProfile,
  QUIZ_QUESTIONS,
  TOWN_BUILDINGS,
  TOWN_DECORATIONS,
  TOWN_STORY_CHAPTERS,
} from './townCatalog';
import { auth, db, handleFirestoreError, isAdminUser, OperationType } from './firebase';

function assertAdmin(): { uid: string; displayName: string } {
  const user = auth.currentUser;
  if (!isAdminUser(user) || !user) {
    throw new Error('Доступ разрешён только подтверждённому аккаунту администратора.');
  }
  return {
    uid: user.uid,
    displayName: (user.displayName?.split(' ')[0] || 'Админ').slice(0, MAX_DISPLAY_NAME_LENGTH),
  };
}

function clampInt(val: number, min: number, max: number): number {
  const n = Number.isFinite(val) ? Math.floor(val) : min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function serializeAdminTownState(state: TownStateRecord, adminUid: string, adminName: string) {
  return {
    factoryLv: clampInt(state.factoryLv, 0, 3),
    bakeryLv: clampInt(state.bakeryLv, 0, 3),
    postLv: clampInt(state.postLv, 0, 3),
    workshopLv: clampInt(state.workshopLv, 0, 3),
    observatoryLv: clampInt(state.observatoryLv, 0, 3),
    stableLv: clampInt(state.stableLv, 0, 3),
    decorRink: Boolean(state.decorRink),
    decorArch: Boolean(state.decorArch),
    decorSnowmen: Boolean(state.decorSnowmen),
    decorLanterns: Boolean(state.decorLanterns),
    decorTrain: Boolean(state.decorTrain),
    decorFireworks: Boolean(state.decorFireworks),
    totalContributed: clampInt(state.totalContributed, 0, 9_999_999),
    updatedByUid: adminUid,
    updatedByName: adminName.slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Админ',
    updatedAt: serverTimestamp(),
  };
}

function serializeAdminProfile(p: TownProfileRecord) {
  return {
    uid: p.uid,
    displayName: p.displayName.slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Гость',
    candies: clampInt(p.candies, 0, 999_999),
    totalEarned: clampInt(p.totalEarned, 0, 999_999),
    contributedCandies: clampInt(p.contributedCandies, 0, 999_999),
    cottageLv: clampInt(p.cottageLv, 0, 3),
    cottageRoofColor: /^#[0-9a-fA-F]{6}$/.test(p.cottageRoofColor) ? p.cottageRoofColor : '#b33d48',
    cottageWallColor: /^#[0-9a-fA-F]{6}$/.test(p.cottageWallColor) ? p.cottageWallColor : '#f2e4cc',
    streakDays: clampInt(p.streakDays, 0, 365),
    lastDailyClaimDay: (p.lastDailyClaimDay || '').slice(0, 12),
    completedTaskIds: p.completedTaskIds.slice(0, 40),
    answeredQuizIds: p.answeredQuizIds.slice(0, 40),
    unlockedItems: p.unlockedItems.slice(0, 80),
    equippedHat: (p.equippedHat || 'hat_santa').slice(0, 32),
    equippedScarf: (p.equippedScarf || 'scarf_cream').slice(0, 32),
    equippedShirt: (p.equippedShirt || 'shirt_crimson').slice(0, 32),
    equippedOrnamentShape: (p.equippedOrnamentShape || 'shape_sphere').slice(0, 32),
    equippedOrnamentPattern: (p.equippedOrnamentPattern || 'pattern_solid').slice(0, 32),
    equippedGiftStyle: (p.equippedGiftStyle || 'gift_classic').slice(0, 32),
    updatedAt: serverTimestamp(),
  };
}

// ---------- FAMILY / MEMBERS ----------

export interface AdminMemberRecord {
  uid: string;
  displayName: string;
}

export async function adminListFamilies(): Promise<string[]> {
  assertAdmin();
  const path = 'families';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.id).sort();
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminListMembers(familyId: string): Promise<AdminMemberRecord[]> {
  assertAdmin();
  const path = `families/${familyId}/members`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => ({
      uid: d.id,
      displayName: String(d.data().displayName ?? 'Без имени'),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminRemoveMember(familyId: string, memberUid: string): Promise<void> {
  assertAdmin();
  const path = `families/${familyId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- WISHES & CLAIMS ----------

export async function adminAddWish(
  familyId: string,
  ownerName: string,
  body: string,
  colorIndex = 0,
  ownerUid?: string,
): Promise<string> {
  const admin = assertAdmin();
  const safeName = ownerName.trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
  const safeBody = body.trim().slice(0, MAX_WISH_BODY_LENGTH);
  if (!safeName) throw new Error('Укажите имя автора желания.');
  if (!safeBody) throw new Error('Напишите текст желания.');

  const wishRef = doc(collection(db, 'families', familyId, 'wishes'));
  const resolvedOwnerUid = ownerUid ? sanitizeId(ownerUid) : admin.uid;
  try {
    await setDoc(wishRef, {
      ownerUid: resolvedOwnerUid,
      ownerName: safeName,
      body: safeBody,
      isClaimed: false,
      colorIndex: clampInt(colorIndex, 0, 15),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return wishRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `families/${familyId}/wishes/${wishRef.id}`);
  }
}

export async function adminUpdateWish(
  familyId: string,
  wishId: string,
  patch: Partial<Pick<WishRecord, 'ownerName' | 'body' | 'isClaimed' | 'colorIndex'>>,
): Promise<void> {
  assertAdmin();
  const path = `families/${familyId}/wishes/${wishId}`;
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.ownerName !== undefined) {
    updateData.ownerName = patch.ownerName.trim().slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Гость';
  }
  if (patch.body !== undefined) {
    updateData.body = patch.body.trim().slice(0, MAX_WISH_BODY_LENGTH) || '—';
  }
  if (patch.isClaimed !== undefined) {
    updateData.isClaimed = Boolean(patch.isClaimed);
  }
  if (patch.colorIndex !== undefined) {
    updateData.colorIndex = clampInt(patch.colorIndex, 0, 15);
  }
  try {
    await updateDoc(doc(db, path), updateData);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteWish(familyId: string, wishId: string): Promise<void> {
  assertAdmin();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'families', familyId, 'wishes', wishId));
  batch.delete(doc(db, 'families', familyId, 'claims', wishId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `families/${familyId}/wishes/${wishId}`);
  }
}

export async function adminReleaseClaim(familyId: string, wishId: string): Promise<void> {
  assertAdmin();
  const batch = writeBatch(db);
  batch.update(doc(db, 'families', familyId, 'wishes', wishId), {
    isClaimed: false,
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'families', familyId, 'claims', wishId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${familyId}/claims/${wishId}`);
  }
}

export async function adminClearAllWishes(familyId: string): Promise<number> {
  assertAdmin();
  const wishesPath = `families/${familyId}/wishes`;
  const claimsPath = `families/${familyId}/claims`;
  try {
    const [wSnap, cSnap] = await Promise.all([
      getDocs(query(collection(db, wishesPath), limit(200))),
      getDocs(query(collection(db, claimsPath), limit(200))),
    ]);
    const batch = writeBatch(db);
    wSnap.docs.forEach((d) => batch.delete(d.ref));
    cSnap.docs.forEach((d) => batch.delete(d.ref));
    if (wSnap.size + cSnap.size > 0) await batch.commit();
    return wSnap.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, wishesPath);
  }
}

export async function adminListAllClaims(familyId: string): Promise<WishClaimRecord[]> {
  assertAdmin();
  const path = `families/${familyId}/claims`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        wishId: String(data.wishId ?? d.id),
        wishOwnerUid: String(data.wishOwnerUid ?? ''),
        takerUid: String(data.takerUid ?? ''),
        takerName: String(data.takerName ?? ''),
        claimedAtMs: Date.now(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---------- TOWN STATE ----------

export async function adminSaveTownState(
  familyId: string,
  nextState: TownStateRecord,
): Promise<void> {
  const admin = assertAdmin();
  const path = `families/${familyId}/townState/current`;
  try {
    await setDoc(doc(db, path), serializeAdminTownState(nextState, admin.uid, admin.displayName));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminSetBuildingLevel(
  familyId: string,
  currentState: TownStateRecord,
  buildingId: TownBuildingId,
  level: number,
): Promise<void> {
  const key = BUILDING_LEVEL_KEYS[buildingId];
  const next: TownStateRecord = {
    ...currentState,
    [key]: clampInt(level, 0, 3),
  };
  await adminSaveTownState(familyId, next);
}

export async function adminSetDecor(
  familyId: string,
  currentState: TownStateRecord,
  decorId: TownDecorId,
  enabled: boolean,
): Promise<void> {
  const next: TownStateRecord = {
    ...currentState,
    [decorId]: Boolean(enabled),
  };
  await adminSaveTownState(familyId, next);
}

export async function adminMaxTown(familyId: string, currentState: TownStateRecord): Promise<void> {
  const next: TownStateRecord = {
    ...currentState,
    factoryLv: 3,
    bakeryLv: 3,
    postLv: 3,
    workshopLv: 3,
    observatoryLv: 3,
    stableLv: 3,
    decorRink: true,
    decorArch: true,
    decorSnowmen: true,
    decorLanterns: true,
    decorTrain: true,
    decorFireworks: true,
    totalContributed: Math.max(currentState.totalContributed, 2500),
  };
  await adminSaveTownState(familyId, next);
}

export async function adminResetTown(familyId: string): Promise<void> {
  await adminSaveTownState(familyId, { ...DEFAULT_TOWN_STATE });
}

export async function adminSetTotalContributed(
  familyId: string,
  currentState: TownStateRecord,
  amount: number,
): Promise<void> {
  await adminSaveTownState(familyId, {
    ...currentState,
    totalContributed: clampInt(amount, 0, 9_999_999),
  });
}

// ---------- TOWN PROFILES / CANDIES ----------

export async function adminSaveTownProfile(
  familyId: string,
  profile: TownProfileRecord,
): Promise<void> {
  assertAdmin();
  const path = `families/${familyId}/townProfiles/${sanitizeId(profile.uid)}`;
  try {
    await setDoc(doc(db, path), serializeAdminProfile(profile));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminAdjustCandies(
  familyId: string,
  profile: TownProfileRecord,
  delta: number,
): Promise<number> {
  const nextCandies = clampInt(profile.candies + delta, 0, 999_999);
  const nextEarned = delta > 0 ? clampInt(profile.totalEarned + delta, 0, 999_999) : profile.totalEarned;
  await adminSaveTownProfile(familyId, {
    ...profile,
    candies: nextCandies,
    totalEarned: nextEarned,
  });
  return nextCandies;
}

export async function adminSetCandies(
  familyId: string,
  profile: TownProfileRecord,
  exactAmount: number,
): Promise<number> {
  const nextCandies = clampInt(exactAmount, 0, 999_999);
  await adminSaveTownProfile(familyId, {
    ...profile,
    candies: nextCandies,
    totalEarned: Math.max(profile.totalEarned, nextCandies),
  });
  return nextCandies;
}

export async function adminSetUserCottage(
  familyId: string,
  profile: TownProfileRecord,
  level: number,
): Promise<void> {
  await adminSaveTownProfile(familyId, {
    ...profile,
    cottageLv: clampInt(level, 0, 3),
  });
}

export async function adminSetUserStreak(
  familyId: string,
  profile: TownProfileRecord,
  streakDays: number,
): Promise<void> {
  await adminSaveTownProfile(familyId, {
    ...profile,
    streakDays: clampInt(streakDays, 0, 365),
  });
}

export async function adminResetUserDaily(
  familyId: string,
  profile: TownProfileRecord,
): Promise<void> {
  await adminSaveTownProfile(familyId, {
    ...profile,
    lastDailyClaimDay: '',
  });
}

export async function adminResetUserTasksAndQuiz(
  familyId: string,
  profile: TownProfileRecord,
): Promise<void> {
  await adminSaveTownProfile(familyId, {
    ...profile,
    completedTaskIds: [],
    answeredQuizIds: [],
  });
}

export async function adminCompleteAllTasksAndStory(
  familyId: string,
  profile: TownProfileRecord,
): Promise<void> {
  const allTasks = Array.from(
    new Set([
      ...profile.completedTaskIds,
      ...FESTIVE_TASKS.map((t) => t.id),
      ...TOWN_STORY_CHAPTERS.map((c) => c.id),
    ]),
  ).slice(0, 40);
  const allQuiz = Array.from(
    new Set([...profile.answeredQuizIds, ...QUIZ_QUESTIONS.map((q) => q.id)]),
  ).slice(0, 40);
  await adminSaveTownProfile(familyId, {
    ...profile,
    completedTaskIds: allTasks,
    answeredQuizIds: allQuiz,
  });
}

export async function adminUnlockAllCosmetics(
  familyId: string,
  profile: TownProfileRecord,
): Promise<void> {
  const allIds = Array.from(new Set(COSMETIC_ITEMS.map((c) => c.id))).slice(0, 80);
  await adminSaveTownProfile(familyId, {
    ...profile,
    unlockedItems: allIds,
  });
}

export async function adminDeleteTownProfile(
  familyId: string,
  uid: string,
): Promise<void> {
  assertAdmin();
  const path = `families/${familyId}/townProfiles/${sanitizeId(uid)}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- SECRET SANTA ----------

export async function adminRemoveSantaPlayer(familyId: string, playerUid: string): Promise<void> {
  assertAdmin();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'families', familyId, 'santaPlayers', playerUid));
  batch.delete(doc(db, 'families', familyId, 'santaAssignments', playerUid));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `families/${familyId}/santaPlayers/${playerUid}`);
  }
}

export async function adminAddBotSantaPlayer(
  familyId: string,
  name: string,
  wishText: string,
  existingPlayers: SantaPlayerRecord[],
): Promise<string> {
  assertAdmin();
  const taken = new Set(existingPlayers.map((p) => p.seatIndex));
  let seatIndex = 0;
  for (let i = 0; i < SANTA_MAX_SEATS; i++) {
    if (!taken.has(i)) {
      seatIndex = i;
      break;
    }
  }
  const botUid = sanitizeId(`guest_${Date.now().toString(36)}`);
  const path = `families/${familyId}/santaPlayers/${botUid}`;
  try {
    await setDoc(doc(db, path), {
      uid: botUid,
      displayName: name.trim().slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Гость',
      seatIndex,
      shirtColor: '#2f8f6b',
      hatColor: '#d93848',
      wishText: wishText.trim().slice(0, MAX_WISH_BODY_LENGTH) || 'Сюрприз к Новому году!',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return botUid;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function adminResetSanta(familyId: string): Promise<number> {
  const admin = assertAdmin();
  const assignPath = `families/${familyId}/santaAssignments`;
  try {
    const snap = await getDocs(query(collection(db, assignPath), limit(100)));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.set(doc(db, 'families', familyId, 'santaState', 'current'), {
      status: 'lobby',
      roundNumber: 0,
      allowDuplicatesAndSelf: true,
      startedByUid: admin.uid,
      startedByName: admin.displayName,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return snap.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, assignPath);
  }
}

// ---------- EXPORT SNAPSHOT ----------

export async function adminExportFamilyData(familyId: string): Promise<Record<string, unknown>> {
  assertAdmin();
  const [membersSnap, wishesSnap, claimsSnap, playersSnap, profilesSnap] = await Promise.all([
    getDocs(query(collection(db, `families/${familyId}/members`), limit(100))),
    getDocs(query(collection(db, `families/${familyId}/wishes`), limit(200))),
    getDocs(query(collection(db, `families/${familyId}/claims`), limit(200))),
    getDocs(query(collection(db, `families/${familyId}/santaPlayers`), limit(50))),
    getDocs(query(collection(db, `families/${familyId}/townProfiles`), limit(100))),
  ]);
  return {
    familyId,
    exportedAt: new Date().toISOString(),
    members: membersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    wishes: wishesSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    claims: claimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    santaPlayers: playersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    townProfiles: profilesSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  };
}

// ---------- F12 BROWSER CONSOLE API (window.wishAdmin) ----------

export interface AdminConsoleContext {
  getFamilyId: () => string | null;
  getWishes: () => WishRecord[];
  getTownState: () => TownStateRecord;
  getTownProfiles: () => TownProfileRecord[];
  getSantaPlayers: () => SantaPlayerRecord[];
  openPanel: () => void;
  triggerFx: (kind: 'fireworks' | 'santa' | 'sleigh' | 'blizzard') => void;
  switchFamily: (familyCode: string) => void;
}

declare global {
  interface Window {
    wishAdmin?: Record<string, unknown>;
  }
}

let consoleBannerShown = false;

export function attachAdminConsole(ctx: AdminConsoleContext): void {
  const requireFamily = (): string => {
    assertAdmin();
    const fid = ctx.getFamilyId();
    if (!fid) {
      throw new Error('Сначала войдите в семью или вызовите wishAdmin.switchFamily("КОД_СЕМЬИ").');
    }
    return fid;
  };

  const findProfile = (uidOrName: string): TownProfileRecord => {
    const profiles = ctx.getTownProfiles();
    const q = uidOrName.trim().toLowerCase();
    const match =
      profiles.find((p) => p.uid === uidOrName) ??
      profiles.find((p) => p.displayName.toLowerCase() === q) ??
      profiles.find((p) => p.displayName.toLowerCase().includes(q));
    if (match) return match;
    if (/^[a-zA-Z0-9_-]{8,}$/.test(uidOrName)) {
      return makeDefaultTownProfile(uidOrName, 'Пользователь');
    }
    throw new Error(
      `Пользователь "${uidOrName}" не найден. Вызовите wishAdmin.listUsers() чтобы увидеть список.`,
    );
  };

  const api = {
    help() {
      console.log(
        `%c[wishAdmin] Команды администратора (mart73413@gmail.com):`,
        'color:#d9a441;font-weight:bold;font-size:13px;',
      );
      console.table([
        { команда: 'wishAdmin.panel()', описание: 'Открыть визуальную админ-панель' },
        { команда: 'wishAdmin.listFamilies()', описание: 'Список всех семей в базе' },
        { команда: 'wishAdmin.switchFamily("КОД")', описание: 'Переключиться на другую семью' },
        { команда: 'wishAdmin.listUsers()', описание: 'Список участников и баланса конфет' },
        { команда: 'wishAdmin.addCandies("ИмяИлиUID", 100)', описание: 'Добавить (или -50 убрать) конфеты' },
        { команда: 'wishAdmin.setCandies("ИмяИлиUID", 500)', описание: 'Задать точное число конфет' },
        { команда: 'wishAdmin.setCottage("ИмяИлиUID", 3)', описание: 'Уровень личного домика (0..3)' },
        { команда: 'wishAdmin.resetDaily("ИмяИлиUID")', описание: 'Сбросить дневную награду' },
        { команда: 'wishAdmin.unlockAll("ИмяИлиUID")', описание: 'Открыть всю косметику' },
        { команда: 'wishAdmin.listWishes()', описание: 'Показать все желания на ёлке' },
        { команда: 'wishAdmin.listClaims()', описание: 'Показать кто исполняет желания' },
        { команда: 'wishAdmin.addWish("Имя", "Текст", 0)', описание: 'Добавить желание на ёлку' },
        { команда: 'wishAdmin.deleteWish("wishId")', описание: 'Удалить желание (и его бронь)' },
        { команда: 'wishAdmin.releaseClaim("wishId")', описание: 'Освободить забронированное желание' },
        { команда: 'wishAdmin.clearAllWishes()', описание: 'Очистить ВСЕ желания с ёлки' },
        { команда: 'wishAdmin.setBuilding("factory", 3)', описание: 'Уровень здания (0..3): ' + TOWN_BUILDINGS.map((b) => b.id).join(', ') },
        { команда: 'wishAdmin.toggleDecor("decorRink", true)', описание: 'Декор: ' + TOWN_DECORATIONS.map((d) => d.id).join(', ') },
        { команда: 'wishAdmin.maxTown()', описание: 'Построить весь город на максимум' },
        { команда: 'wishAdmin.resetTown()', описание: 'Сбросить весь город до ур. 0' },
        { команда: 'wishAdmin.resetSanta()', описание: 'Сбросить раунд и карточки Тайного Санты' },
        { команда: 'wishAdmin.fx("fireworks")', описание: 'Эффекты: fireworks | santa | sleigh | blizzard' },
        { команда: 'wishAdmin.exportData()', описание: 'Выгрузить JSON текущей семьи' },
      ]);
    },
    panel() {
      assertAdmin();
      ctx.openPanel();
      return 'Админ-панель открыта.';
    },
    listFamilies() {
      return adminListFamilies();
    },
    switchFamily(code: string) {
      assertAdmin();
      ctx.switchFamily(code.trim().toUpperCase());
      return `Переключено на семью ${code.trim().toUpperCase()}`;
    },
    listUsers() {
      assertAdmin();
      const rows = ctx.getTownProfiles().map((p) => ({
        uid: p.uid,
        имя: p.displayName,
        конфеты: p.candies,
        домик: p.cottageLv,
        вложено: p.contributedCandies,
        серияДней: p.streakDays,
      }));
      console.table(rows);
      return rows;
    },
    async addCandies(uidOrName: string, delta: number) {
      const fid = requireFamily();
      const prof = findProfile(uidOrName);
      const next = await adminAdjustCandies(fid, prof, delta);
      return `${prof.displayName}: ${prof.candies} → ${next} конфет`;
    },
    async setCandies(uidOrName: string, amount: number) {
      const fid = requireFamily();
      const prof = findProfile(uidOrName);
      const next = await adminSetCandies(fid, prof, amount);
      return `${prof.displayName}: установлено ${next} конфет`;
    },
    async setCottage(uidOrName: string, level: number) {
      const fid = requireFamily();
      const prof = findProfile(uidOrName);
      await adminSetUserCottage(fid, prof, level);
      return `${prof.displayName}: уровень домика = ${clampInt(level, 0, 3)}`;
    },
    async resetDaily(uidOrName: string) {
      const fid = requireFamily();
      const prof = findProfile(uidOrName);
      await adminResetUserDaily(fid, prof);
      return `${prof.displayName}: дневная награда снова доступна`;
    },
    async unlockAll(uidOrName: string) {
      const fid = requireFamily();
      const prof = findProfile(uidOrName);
      await adminUnlockAllCosmetics(fid, prof);
      return `${prof.displayName}: вся косметика открыта`;
    },
    listWishes() {
      assertAdmin();
      const rows = ctx.getWishes().map((w) => ({
        id: w.id,
        автор: w.ownerName,
        текст: w.body.slice(0, 60),
        взято: w.isClaimed,
      }));
      console.table(rows);
      return rows;
    },
    async listClaims() {
      const fid = requireFamily();
      const claims = await adminListAllClaims(fid);
      console.table(claims);
      return claims;
    },
    async addWish(ownerName: string, body: string, colorIndex = 0) {
      const fid = requireFamily();
      const id = await adminAddWish(fid, ownerName, body, colorIndex);
      return `Добавлено желание id=${id}`;
    },
    async deleteWish(wishId: string) {
      const fid = requireFamily();
      await adminDeleteWish(fid, wishId);
      return `Желание ${wishId} удалено.`;
    },
    async releaseClaim(wishId: string) {
      const fid = requireFamily();
      await adminReleaseClaim(fid, wishId);
      return `Бронь с желания ${wishId} снята.`;
    },
    async clearAllWishes() {
      const fid = requireFamily();
      const count = await adminClearAllWishes(fid);
      return `Удалено желаний: ${count}`;
    },
    async setBuilding(buildingId: TownBuildingId, level: number) {
      const fid = requireFamily();
      await adminSetBuildingLevel(fid, ctx.getTownState(), buildingId, level);
      return `Здание ${buildingId}: уровень ${clampInt(level, 0, 3)}`;
    },
    async toggleDecor(decorId: TownDecorId, enabled: boolean) {
      const fid = requireFamily();
      await adminSetDecor(fid, ctx.getTownState(), decorId, enabled);
      return `Декор ${decorId}: ${enabled ? 'вкл' : 'выкл'}`;
    },
    async maxTown() {
      const fid = requireFamily();
      await adminMaxTown(fid, ctx.getTownState());
      return 'Город построен на максимум (Lv.3 + все украшения)!';
    },
    async resetTown() {
      const fid = requireFamily();
      await adminResetTown(fid);
      return 'Город полностью сброшен до Lv.0.';
    },
    async setTotalContributed(amount: number) {
      const fid = requireFamily();
      await adminSetTotalContributed(fid, ctx.getTownState(), amount);
      return `Всего вложено конфет: ${clampInt(amount, 0, 9_999_999)}`;
    },
    async resetSanta() {
      const fid = requireFamily();
      const removed = await adminResetSanta(fid);
      return `Тайный Санта сброшен. Удалено карточек: ${removed}`;
    },
    fx(kind: 'fireworks' | 'santa' | 'sleigh' | 'blizzard') {
      assertAdmin();
      ctx.triggerFx(kind);
      return `Эффект запущен: ${kind}`;
    },
    async exportData() {
      const fid = requireFamily();
      const data = await adminExportFamilyData(fid);
      console.log(data);
      return data;
    },
  };

  window.wishAdmin = api;

  if (!consoleBannerShown) {
    consoleBannerShown = true;
    console.info(
      '%c🎄 Режим администратора активен! Введите wishAdmin.help() для списка команд или нажмите Ctrl+Shift+A.',
      'color:#ffd76a;background:#1d2430;padding:4px 8px;border-radius:6px;font-weight:bold;',
    );
  }
}

export function detachAdminConsole(): void {
  if (typeof window !== 'undefined' && 'wishAdmin' in window) {
    delete window.wishAdmin;
  }
  consoleBannerShown = false;
}
