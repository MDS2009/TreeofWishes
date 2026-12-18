import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_TOWN_STATE,
  getBuildingLevel,
  getCosmeticById,
  getDailyRewardAmount,
  getTodayDayKey,
  getYesterdayDayKey,
  isBuildingUnlocked,
  makeDefaultTownProfile,
  TOWN_BUILDINGS,
  TOWN_DECORATIONS,
  COTTAGE_LEVEL_COSTS,
} from './townCatalog';
import {
  BUILDING_LEVEL_KEYS,
  type CosmeticSlot,
  type TownBuildingId,
  type TownDecorId,
  type TownProfileRecord,
  type TownStateRecord,
} from '../types/town';
import { MAX_DISPLAY_NAME_LENGTH } from '../types/wishlist';
import { db, handleFirestoreError, OperationType } from './firebase';

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  return Date.now();
}

function safeStringList(val: unknown, max: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.length <= 40)
    .slice(0, max);
}

function parseTownState(data: Record<string, unknown>): TownStateRecord {
  return {
    factoryLv: clampInt(data.factoryLv, 0, 3),
    bakeryLv: clampInt(data.bakeryLv, 0, 3),
    postLv: clampInt(data.postLv, 0, 3),
    workshopLv: clampInt(data.workshopLv, 0, 3),
    observatoryLv: clampInt(data.observatoryLv, 0, 3),
    stableLv: clampInt(data.stableLv, 0, 3),
    decorRink: Boolean(data.decorRink),
    decorArch: Boolean(data.decorArch),
    decorSnowmen: Boolean(data.decorSnowmen),
    decorLanterns: Boolean(data.decorLanterns),
    decorTrain: Boolean(data.decorTrain),
    decorFireworks: Boolean(data.decorFireworks),
    totalContributed: clampInt(data.totalContributed, 0, 9_999_999),
    updatedByUid: String(data.updatedByUid ?? ''),
    updatedByName: String(data.updatedByName ?? ''),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function clampInt(val: unknown, min: number, max: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : min;
  return Math.max(min, Math.min(max, n));
}

function parseTownProfile(uid: string, data: Record<string, unknown>): TownProfileRecord {
  const fallback = makeDefaultTownProfile(uid, String(data.displayName ?? 'Гость'));
  return {
    uid,
    displayName: String(data.displayName ?? fallback.displayName).slice(0, MAX_DISPLAY_NAME_LENGTH),
    candies: clampInt(data.candies, 0, 999_999),
    totalEarned: clampInt(data.totalEarned, 0, 999_999),
    contributedCandies: clampInt(data.contributedCandies, 0, 999_999),
    cottageLv: clampInt(data.cottageLv, 0, 3),
    cottageRoofColor:
      typeof data.cottageRoofColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.cottageRoofColor)
        ? data.cottageRoofColor
        : fallback.cottageRoofColor,
    cottageWallColor:
      typeof data.cottageWallColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.cottageWallColor)
        ? data.cottageWallColor
        : fallback.cottageWallColor,
    streakDays: clampInt(data.streakDays, 0, 365),
    lastDailyClaimDay: typeof data.lastDailyClaimDay === 'string' ? data.lastDailyClaimDay.slice(0, 12) : '',
    completedTaskIds: safeStringList(data.completedTaskIds, 40),
    answeredQuizIds: safeStringList(data.answeredQuizIds, 40),
    unlockedItems: Array.from(new Set([...fallback.unlockedItems, ...safeStringList(data.unlockedItems, 80)])).slice(0, 80),
    equippedHat: String(data.equippedHat ?? fallback.equippedHat).slice(0, 32),
    equippedScarf: String(data.equippedScarf ?? fallback.equippedScarf).slice(0, 32),
    equippedShirt: String(data.equippedShirt ?? fallback.equippedShirt).slice(0, 32),
    equippedOrnamentShape: String(data.equippedOrnamentShape ?? fallback.equippedOrnamentShape).slice(0, 32),
    equippedOrnamentPattern: String(data.equippedOrnamentPattern ?? fallback.equippedOrnamentPattern).slice(0, 32),
    equippedGiftStyle: String(data.equippedGiftStyle ?? fallback.equippedGiftStyle).slice(0, 32),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function serializeState(state: TownStateRecord, uid: string, name: string) {
  return {
    factoryLv: state.factoryLv,
    bakeryLv: state.bakeryLv,
    postLv: state.postLv,
    workshopLv: state.workshopLv,
    observatoryLv: state.observatoryLv,
    stableLv: state.stableLv,
    decorRink: state.decorRink,
    decorArch: state.decorArch,
    decorSnowmen: state.decorSnowmen,
    decorLanterns: state.decorLanterns,
    decorTrain: state.decorTrain,
    decorFireworks: state.decorFireworks,
    totalContributed: Math.min(9_999_999, Math.max(0, Math.floor(state.totalContributed))),
    updatedByUid: uid,
    updatedByName: name.slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Гость',
    updatedAt: serverTimestamp(),
  };
}

function serializeProfile(p: TownProfileRecord, displayName?: string) {
  return {
    uid: p.uid,
    displayName: (displayName ?? p.displayName).slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Гость',
    candies: Math.min(999_999, Math.max(0, Math.floor(p.candies))),
    totalEarned: Math.min(999_999, Math.max(0, Math.floor(p.totalEarned))),
    contributedCandies: Math.min(999_999, Math.max(0, Math.floor(p.contributedCandies))),
    cottageLv: clampInt(p.cottageLv, 0, 3),
    cottageRoofColor: p.cottageRoofColor,
    cottageWallColor: p.cottageWallColor,
    streakDays: clampInt(p.streakDays, 0, 365),
    lastDailyClaimDay: p.lastDailyClaimDay.slice(0, 12),
    completedTaskIds: p.completedTaskIds.slice(0, 40),
    answeredQuizIds: p.answeredQuizIds.slice(0, 40),
    unlockedItems: p.unlockedItems.slice(0, 80),
    equippedHat: p.equippedHat.slice(0, 32),
    equippedScarf: p.equippedScarf.slice(0, 32),
    equippedShirt: p.equippedShirt.slice(0, 32),
    equippedOrnamentShape: p.equippedOrnamentShape.slice(0, 32),
    equippedOrnamentPattern: p.equippedOrnamentPattern.slice(0, 32),
    equippedGiftStyle: p.equippedGiftStyle.slice(0, 32),
    updatedAt: serverTimestamp(),
  };
}

export function subscribeTownState(
  familyId: string,
  onData: (state: TownStateRecord) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `families/${familyId}/townState/current`;
  return onSnapshot(
    doc(db, path),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_TOWN_STATE });
        return;
      }
      onData(parseTownState(snap.data()));
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    },
  );
}

export function subscribeTownProfiles(
  familyId: string,
  onData: (profiles: TownProfileRecord[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `families/${familyId}/townProfiles`;
  const q = query(collection(db, path), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => parseTownProfile(d.id, d.data()));
      items.sort((a, b) => b.contributedCandies - a.contributedCandies || a.displayName.localeCompare(b.displayName));
      onData(items);
    },
    (err) => {
      onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function claimDailyCandyReward(
  familyId: string,
  profile: TownProfileRecord,
  displayName: string,
): Promise<{ reward: number; nextStreak: number }> {
  const today = getTodayDayKey();
  if (profile.lastDailyClaimDay === today) {
    throw new Error('Ежедневная награда за сегодня уже получена!');
  }
  const yesterday = getYesterdayDayKey();
  const nextStreak = profile.lastDailyClaimDay === yesterday ? Math.min(365, profile.streakDays + 1) : 1;
  const reward = getDailyRewardAmount(nextStreak);

  const nextProfile: TownProfileRecord = {
    ...profile,
    candies: profile.candies + reward,
    totalEarned: profile.totalEarned + reward,
    streakDays: nextStreak,
    lastDailyClaimDay: today,
  };

  const path = `families/${familyId}/townProfiles/${profile.uid}`;
  const batch = writeBatch(db);
  batch.set(doc(db, path), serializeProfile(nextProfile, displayName));
  try {
    await batch.commit();
    return { reward, nextStreak };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function grantCandies(
  familyId: string,
  profile: TownProfileRecord,
  displayName: string,
  amount: number,
  options?: { completeTaskId?: string; answerQuizId?: string },
): Promise<void> {
  const add = Math.max(0, Math.min(500, Math.floor(amount)));
  const completedTaskIds =
    options?.completeTaskId && !profile.completedTaskIds.includes(options.completeTaskId)
      ? [...profile.completedTaskIds, options.completeTaskId].slice(0, 40)
      : profile.completedTaskIds;
  const answeredQuizIds =
    options?.answerQuizId && !profile.answeredQuizIds.includes(options.answerQuizId)
      ? [...profile.answeredQuizIds, options.answerQuizId].slice(0, 40)
      : profile.answeredQuizIds;

  const nextProfile: TownProfileRecord = {
    ...profile,
    candies: profile.candies + add,
    totalEarned: profile.totalEarned + add,
    completedTaskIds,
    answeredQuizIds,
  };
  const path = `families/${familyId}/townProfiles/${profile.uid}`;
  const batch = writeBatch(db);
  batch.set(doc(db, path), serializeProfile(nextProfile, displayName));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upgradeTownBuilding(params: {
  familyId: string;
  state: TownStateRecord;
  profile: TownProfileRecord;
  displayName: string;
  buildingId: TownBuildingId;
}): Promise<{ nextLevel: number; cost: number }> {
  const { familyId, state, profile, displayName, buildingId } = params;
  const meta = TOWN_BUILDINGS.find((b) => b.id === buildingId);
  if (!meta) throw new Error('Здание не найдено.');
  if (!isBuildingUnlocked(state, buildingId)) {
    throw new Error(`Сначала улучшите: ${meta.unlockRequirement?.label}`);
  }
  const curLv = getBuildingLevel(state, buildingId);
  if (curLv >= 3) throw new Error('Это здание уже полностью восстановлено!');
  const cost = meta.levelCosts[curLv];
  if (profile.candies < cost) {
    throw new Error(`Недостаточно конфет: нужно ${cost}, а у вас ${profile.candies}.`);
  }

  const key = BUILDING_LEVEL_KEYS[buildingId];
  const nextState: TownStateRecord = {
    ...state,
    [key]: curLv + 1,
    totalContributed: state.totalContributed + cost,
  };
  const nextProfile: TownProfileRecord = {
    ...profile,
    candies: profile.candies - cost,
    contributedCandies: profile.contributedCandies + cost,
  };

  const batch = writeBatch(db);
  batch.set(
    doc(db, 'families', familyId, 'townState', 'current'),
    serializeState(nextState, profile.uid, displayName),
  );
  batch.set(
    doc(db, 'families', familyId, 'townProfiles', profile.uid),
    serializeProfile(nextProfile, displayName),
  );

  try {
    await batch.commit();
    return { nextLevel: curLv + 1, cost };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${familyId}/townState/current`);
  }
}

export async function buyTownDecoration(params: {
  familyId: string;
  state: TownStateRecord;
  profile: TownProfileRecord;
  displayName: string;
  decorId: TownDecorId;
}): Promise<void> {
  const { familyId, state, profile, displayName, decorId } = params;
  const meta = TOWN_DECORATIONS.find((d) => d.id === decorId);
  if (!meta) throw new Error('Украшение не найдено.');
  if (state[decorId]) throw new Error('Это украшение уже установлено в городе!');
  if (profile.candies < meta.cost) {
    throw new Error(`Недостаточно конфет: нужно ${meta.cost}, а у вас ${profile.candies}.`);
  }

  const nextState: TownStateRecord = {
    ...state,
    [decorId]: true,
    totalContributed: state.totalContributed + meta.cost,
  };
  const nextProfile: TownProfileRecord = {
    ...profile,
    candies: profile.candies - meta.cost,
    contributedCandies: profile.contributedCandies + meta.cost,
  };

  const batch = writeBatch(db);
  batch.set(
    doc(db, 'families', familyId, 'townState', 'current'),
    serializeState(nextState, profile.uid, displayName),
  );
  batch.set(
    doc(db, 'families', familyId, 'townProfiles', profile.uid),
    serializeProfile(nextProfile, displayName),
  );
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${familyId}/townState/current`);
  }
}

export async function upgradePersonalCottage(
  familyId: string,
  profile: TownProfileRecord,
  displayName: string,
): Promise<number> {
  if (profile.cottageLv >= 3) throw new Error('Ваш домик уже полностью обустроен!');
  const cost = COTTAGE_LEVEL_COSTS[profile.cottageLv];
  if (profile.candies < cost) {
    throw new Error(`Недостаточно конфет: нужно ${cost}, а у вас ${profile.candies}.`);
  }
  const nextLv = profile.cottageLv + 1;
  const nextProfile: TownProfileRecord = {
    ...profile,
    candies: profile.candies - cost,
    cottageLv: nextLv,
  };
  const path = `families/${familyId}/townProfiles/${profile.uid}`;
  const batch = writeBatch(db);
  batch.set(doc(db, path), serializeProfile(nextProfile, displayName));
  try {
    await batch.commit();
    return nextLv;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateCottageColors(
  familyId: string,
  profile: TownProfileRecord,
  displayName: string,
  roofColor: string,
  wallColor: string,
): Promise<void> {
  const nextProfile: TownProfileRecord = {
    ...profile,
    cottageRoofColor: roofColor,
    cottageWallColor: wallColor,
  };
  const path = `families/${familyId}/townProfiles/${profile.uid}`;
  const batch = writeBatch(db);
  batch.set(doc(db, path), serializeProfile(nextProfile, displayName));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

const SLOT_FIELD: Record<
  CosmeticSlot,
  | 'equippedHat'
  | 'equippedScarf'
  | 'equippedShirt'
  | 'equippedOrnamentShape'
  | 'equippedOrnamentPattern'
  | 'equippedGiftStyle'
> = {
  hat: 'equippedHat',
  scarf: 'equippedScarf',
  shirt: 'equippedShirt',
  ornamentShape: 'equippedOrnamentShape',
  ornamentPattern: 'equippedOrnamentPattern',
  giftStyle: 'equippedGiftStyle',
};

export async function buyOrEquipCosmetic(
  familyId: string,
  profile: TownProfileRecord,
  displayName: string,
  itemId: string,
): Promise<'bought' | 'equipped'> {
  const meta = getCosmeticById(itemId);
  if (!meta) throw new Error('Предмет не найден.');
  const alreadyOwned = Boolean(meta.defaultOwned || profile.unlockedItems.includes(itemId));
  let candies = profile.candies;
  let unlockedItems = profile.unlockedItems;

  if (!alreadyOwned) {
    if (candies < meta.price) {
      throw new Error(`Недостаточно конфет: нужно ${meta.price}, а у вас ${candies}.`);
    }
    candies -= meta.price;
    unlockedItems = Array.from(new Set([...unlockedItems, itemId])).slice(0, 80);
  }

  const field = SLOT_FIELD[meta.slot];
  const nextProfile: TownProfileRecord = {
    ...profile,
    candies,
    unlockedItems,
    [field]: itemId,
  };
  const path = `families/${familyId}/townProfiles/${profile.uid}`;
  const batch = writeBatch(db);
  batch.set(doc(db, path), serializeProfile(nextProfile, displayName));
  try {
    await batch.commit();
    return alreadyOwned ? 'equipped' : 'bought';
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
