import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_WISH_BODY_LENGTH,
  SANTA_MAX_SEATS,
  type SantaAssignmentRecord,
  type SantaPlayerRecord,
  type SantaStateRecord,
} from '../types/wishlist';
import { db, handleFirestoreError, OperationType } from './firebase';

function toMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  return Date.now();
}

export function validateSantaWish(wishText: string): string | null {
  const trimmed = wishText.trim();
  if (!trimmed) return 'Напишите своё желание для карточки Тайного Санты.';
  if (trimmed.length > MAX_WISH_BODY_LENGTH) {
    return `Желание должно быть не длиннее ${MAX_WISH_BODY_LENGTH} символов.`;
  }
  return null;
}

export function subscribeSantaPlayers(
  familyId: string,
  onData: (players: SantaPlayerRecord[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `families/${familyId}/santaPlayers`;
  const q = query(collection(db, path), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SantaPlayerRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? ''),
          seatIndex: Number.isInteger(data.seatIndex) ? data.seatIndex : 0,
          shirtColor: String(data.shirtColor ?? '#c93a4b'),
          hatColor: String(data.hatColor ?? '#d93848'),
          wishText: String(data.wishText ?? ''),
          joinedAtMs: toMs(data.joinedAt),
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      items.sort((a, b) => a.seatIndex - b.seatIndex || a.joinedAtMs - b.joinedAtMs);
      onData(items);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeSantaState(
  familyId: string,
  onData: (state: SantaStateRecord | null) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `families/${familyId}/santaState/current`;
  return onSnapshot(
    doc(db, path),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        status: data.status === 'started' ? 'started' : 'lobby',
        roundNumber: Number.isInteger(data.roundNumber) ? data.roundNumber : 0,
        allowDuplicatesAndSelf:
          typeof data.allowDuplicatesAndSelf === 'boolean' ? data.allowDuplicatesAndSelf : true,
        startedByUid: String(data.startedByUid ?? ''),
        startedByName: String(data.startedByName ?? ''),
        updatedAtMs: toMs(data.updatedAt),
      });
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeMySantaAssignment(
  familyId: string,
  uid: string,
  onData: (assignment: SantaAssignmentRecord | null) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `families/${familyId}/santaAssignments/${uid}`;
  return onSnapshot(
    doc(db, path),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        takerUid: String(data.takerUid ?? uid),
        takerName: String(data.takerName ?? ''),
        targetUid: String(data.targetUid ?? ''),
        targetName: String(data.targetName ?? ''),
        wishText: String(data.wishText ?? ''),
        roundNumber: Number.isInteger(data.roundNumber) ? data.roundNumber : 1,
        allowDuplicatesAndSelf: Boolean(data.allowDuplicatesAndSelf),
        assignedAtMs: toMs(data.assignedAt),
      });
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function findFirstFreeSeat(players: SantaPlayerRecord[], myUid?: string): number {
  const taken = new Set(players.filter((p) => p.uid !== myUid).map((p) => p.seatIndex));
  for (let i = 0; i < SANTA_MAX_SEATS; i++) {
    if (!taken.has(i)) return i;
  }
  return 0;
}

export async function joinOrUpdateSantaSeat(params: {
  familyId: string;
  uid: string;
  displayName: string;
  seatIndex: number;
  shirtColor: string;
  hatColor: string;
  wishText: string;
  exists: boolean;
}): Promise<void> {
  const wishErr = validateSantaWish(params.wishText);
  if (wishErr) throw new Error(wishErr);

  const safeName = params.displayName.trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
  if (!safeName) throw new Error('Укажите имя для персонажа.');

  const safeSeat = Math.max(0, Math.min(SANTA_MAX_SEATS - 1, Math.floor(params.seatIndex)));
  const safeWish = params.wishText.trim().slice(0, MAX_WISH_BODY_LENGTH);
  const path = `families/${params.familyId}/santaPlayers/${params.uid}`;
  const ref = doc(db, path);

  try {
    if (params.exists) {
      await updateDoc(ref, {
        displayName: safeName,
        seatIndex: safeSeat,
        shirtColor: params.shirtColor,
        hatColor: params.hatColor,
        wishText: safeWish,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: params.uid,
        displayName: safeName,
        seatIndex: safeSeat,
        shirtColor: params.shirtColor,
        hatColor: params.hatColor,
        wishText: safeWish,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      params.exists ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }
}

export async function leaveSantaSeat(
  familyId: string,
  uid: string,
  hasAssignment: boolean,
): Promise<void> {
  const playerPath = `families/${familyId}/santaPlayers/${uid}`;
  try {
    if (hasAssignment) {
      await deleteDoc(doc(db, `families/${familyId}/santaAssignments/${uid}`));
    }
    await deleteDoc(doc(db, playerPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, playerPath);
  }
}

function buildDerangement(players: SantaPlayerRecord[]): SantaPlayerRecord[] {
  const n = players.length;
  const indices = Array.from({ length: n }, (_, i) => i);
  // Attempt random Fisher-Yates derangement first
  for (let attempt = 0; attempt < 40; attempt++) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    if (indices.every((val, idx) => val !== idx)) {
      return indices.map((i) => players[i]);
    }
  }
  // Fallback cyclic shift guarantees no self-draw and no duplicates for n >= 2
  const shift = 1 + Math.floor(Math.random() * (n - 1));
  return players.map((_, idx) => players[(idx + shift) % n]);
}

export async function startSantaDraw(params: {
  familyId: string;
  players: SantaPlayerRecord[];
  currentRound: number;
  allowDuplicatesAndSelf: boolean;
  starterUid: string;
  starterName: string;
}): Promise<number> {
  const { familyId, players, currentRound, allowDuplicatesAndSelf, starterUid, starterName } =
    params;

  if (players.length === 0) {
    throw new Error('На диванах пока никого нет — добавьтесь в комнату первым!');
  }
  if (!allowDuplicatesAndSelf && players.length < 2) {
    throw new Error(
      'Для игры без повторов и своей карточки нужно минимум 2 человека. Либо включите «Разрешить повторы и свою карточку».',
    );
  }

  const nextRound = Math.max(1, Math.min(9999, currentRound + 1));
  const targets = allowDuplicatesAndSelf
    ? // Independent random draw WITH replacement: duplicates AND self-draws are allowed!
      players.map(() => players[Math.floor(Math.random() * players.length)])
    : buildDerangement(players);

  const batch = writeBatch(db);
  const stateRef = doc(db, 'families', familyId, 'santaState', 'current');
  batch.set(stateRef, {
    status: 'started',
    roundNumber: nextRound,
    allowDuplicatesAndSelf,
    startedByUid: starterUid,
    startedByName: starterName.slice(0, MAX_DISPLAY_NAME_LENGTH),
    updatedAt: serverTimestamp(),
  });

  players.forEach((taker, idx) => {
    const target = targets[idx];
    const assignRef = doc(db, 'families', familyId, 'santaAssignments', taker.uid);
    batch.set(assignRef, {
      takerUid: taker.uid,
      takerName: taker.displayName.slice(0, MAX_DISPLAY_NAME_LENGTH),
      targetUid: target.uid,
      targetName: target.displayName.slice(0, MAX_DISPLAY_NAME_LENGTH),
      wishText: target.wishText.slice(0, MAX_WISH_BODY_LENGTH),
      roundNumber: nextRound,
      allowDuplicatesAndSelf,
      assignedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
    return nextRound;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `families/${familyId}/santaState/current`);
  }
}
