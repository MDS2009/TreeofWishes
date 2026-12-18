import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  FAMILY_CODE_PATTERN,
  MAX_DISPLAY_NAME_LENGTH,
  MAX_FAMILY_CODE_LENGTH,
  MAX_WISH_BODY_LENGTH,
  MIN_FAMILY_CODE_LENGTH,
  REVEAL_ISO,
  type WishClaimRecord,
  type WishRecord,
} from '../types/wishlist';
import { db, handleFirestoreError, OperationType } from './firebase';

export function normalizeFamilyCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '-');
}

export function validateFamilyCode(code: string): string | null {
  if (code.length < MIN_FAMILY_CODE_LENGTH || code.length > MAX_FAMILY_CODE_LENGTH) {
    return `Код семьи должен быть от ${MIN_FAMILY_CODE_LENGTH} до ${MAX_FAMILY_CODE_LENGTH} символов.`;
  }
  if (!FAMILY_CODE_PATTERN.test(code)) {
    return 'Используйте только латинские буквы, цифры, дефис или подчёркивание.';
  }
  return null;
}

export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Укажите имя, которое появится на шариках.';
  if (trimmed.length > MAX_DISPLAY_NAME_LENGTH) {
    return `Имя должно быть не длиннее ${MAX_DISPLAY_NAME_LENGTH} символов.`;
  }
  return null;
}

export function validateWishBody(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) return 'Напишите хотя бы пару слов для Деда Мороза.';
  if (trimmed.length > MAX_WISH_BODY_LENGTH) {
    return `Письмо должно быть не длиннее ${MAX_WISH_BODY_LENGTH} символов.`;
  }
  return null;
}

function toMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  return Date.now();
}

export async function joinOrCreateFamily(
  rawCode: string,
  rawDisplayName: string,
  uid: string,
): Promise<{ familyId: string; displayName: string }> {
  const familyId = normalizeFamilyCode(rawCode);
  const codeErr = validateFamilyCode(familyId);
  if (codeErr) throw new Error(codeErr);

  const displayName = rawDisplayName.trim();
  const nameErr = validateDisplayName(displayName);
  if (nameErr) throw new Error(nameErr);

  const familyRef = doc(db, 'families', familyId);
  const memberRef = doc(db, 'families', familyId, 'members', uid);

  let familyExists = false;
  try {
    const snap = await getDoc(familyRef);
    familyExists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `families/${familyId}`);
  }

  let memberExists = false;
  try {
    const memberSnap = await getDoc(memberRef);
    memberExists = memberSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `families/${familyId}/members/${uid}`);
  }

  if (!familyExists) {
    const batch = writeBatch(db);
    batch.set(familyRef, {
      code: familyId,
      createdByUid: uid,
      revealAtIso: REVEAL_ISO,
      createdAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid,
      displayName,
      joinedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `families/${familyId}`);
    }
    return { familyId, displayName };
  }

  try {
    if (memberExists) {
      await updateDoc(memberRef, { displayName });
    } else {
      await setDoc(memberRef, {
        uid,
        displayName,
        joinedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `families/${familyId}/members/${uid}`);
  }

  return { familyId, displayName };
}

export function subscribeWishes(
  familyId: string,
  onData: (wishes: WishRecord[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `families/${familyId}/wishes`;
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: WishRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerUid: String(data.ownerUid ?? ''),
          ownerName: String(data.ownerName ?? ''),
          body: String(data.body ?? ''),
          isClaimed: Boolean(data.isClaimed),
          colorIndex: Number.isInteger(data.colorIndex) ? data.colorIndex : 0,
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      items.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(items);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeClaims(
  familyId: string,
  uid: string,
  revealed: boolean,
  onData: (claims: Record<string, WishClaimRecord>) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `families/${familyId}/claims`;
  // Before 2027-01-01 00:00 MSK, Firestore rules strictly forbid reading claims for own wishes.
  const q = revealed
    ? query(collection(db, path), limit(100))
    : query(collection(db, path), where('wishOwnerUid', '!=', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, WishClaimRecord> = {};
      snapshot.docs.forEach((d) => {
        const data = d.data();
        map[d.id] = {
          wishId: String(data.wishId ?? d.id),
          wishOwnerUid: String(data.wishOwnerUid ?? ''),
          takerUid: String(data.takerUid ?? ''),
          takerName: String(data.takerName ?? ''),
          claimedAtMs: toMs(data.claimedAt),
        };
      });
      onData(map);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function createWish(
  familyId: string,
  ownerUid: string,
  ownerName: string,
  rawBody: string,
  colorIndex: number,
): Promise<string> {
  const bodyErr = validateWishBody(rawBody);
  if (bodyErr) throw new Error(bodyErr);

  const wishRef = doc(collection(db, 'families', familyId, 'wishes'));
  const safeColor = Math.max(0, Math.min(15, Math.floor(colorIndex)));
  try {
    await setDoc(wishRef, {
      ownerUid,
      ownerName: ownerName.slice(0, MAX_DISPLAY_NAME_LENGTH),
      body: rawBody.trim().slice(0, MAX_WISH_BODY_LENGTH),
      isClaimed: false,
      colorIndex: safeColor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return wishRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `families/${familyId}/wishes/${wishRef.id}`);
  }
}

export async function updateWishBody(
  familyId: string,
  wishId: string,
  ownerName: string,
  rawBody: string,
  colorIndex: number,
): Promise<void> {
  const bodyErr = validateWishBody(rawBody);
  if (bodyErr) throw new Error(bodyErr);

  const wishRef = doc(db, 'families', familyId, 'wishes', wishId);
  const safeColor = Math.max(0, Math.min(15, Math.floor(colorIndex)));
  try {
    await updateDoc(wishRef, {
      body: rawBody.trim().slice(0, MAX_WISH_BODY_LENGTH),
      ownerName: ownerName.slice(0, MAX_DISPLAY_NAME_LENGTH),
      colorIndex: safeColor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `families/${familyId}/wishes/${wishId}`);
  }
}

export async function deleteWish(
  familyId: string,
  wishId: string,
  isClaimed: boolean,
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'families', familyId, 'wishes', wishId));
  if (isClaimed) {
    batch.delete(doc(db, 'families', familyId, 'claims', wishId));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `families/${familyId}/wishes/${wishId}`);
  }
}

export async function claimWish(
  familyId: string,
  wish: WishRecord,
  takerUid: string,
  takerName: string,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'families', familyId, 'wishes', wish.id), {
    isClaimed: true,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'families', familyId, 'claims', wish.id), {
    wishId: wish.id,
    wishOwnerUid: wish.ownerUid,
    takerUid,
    takerName: takerName.slice(0, MAX_DISPLAY_NAME_LENGTH),
    claimedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `families/${familyId}/claims/${wish.id}`);
  }
}

export async function releaseWishClaim(familyId: string, wishId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'families', familyId, 'wishes', wishId), {
    isClaimed: false,
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'families', familyId, 'claims', wishId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `families/${familyId}/claims/${wishId}`);
  }
}
