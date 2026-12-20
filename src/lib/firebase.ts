import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_EMAIL = 'mart73413@gmail.com';

export function isAdminUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase configuration error: the client is offline.');
    }
  }
}

export function formatReadableError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return 'Превышен дневной лимит бесплатной базы данных. Попробуйте завтра.';
  }
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Недостаточно прав для этого действия. Проверьте вход, подтверждение почты и код семьи.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Окно входа закрыто. Попробуйте снова.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Браузер заблокировал окно входа. Разрешите всплывающие окна для сайта.';
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return 'Неверная почта или пароль.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Проверьте правильность адреса электронной почты.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'Этот адрес почты уже зарегистрирован. Попробуйте войти или сбросить пароль.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Пароль слишком короткий — нужно минимум 6 символов.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Слишком много попыток подряд. Подождите пару минут и попробуйте снова.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Вход по почте и паролю ещё не включён в консоли Firebase (Authentication → Sign-in method → Email/Password).';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Ошибка сети. Проверьте подключение к интернету.';
  }
  if (raw.includes('auth/missing-password')) {
    return 'Введите пароль.';
  }
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error && parsed.error.includes('Missing or insufficient permissions')) {
        return 'Недостаточно прав для этой операции. Проверьте код семьи.';
      }
      if (parsed.error && parsed.error.includes('Quota exceeded')) {
        return 'Превышен дневной лимит базы данных. Лимит обновится завтра.';
      }
    } catch {
      // ignore parse error
    }
  }
  return raw;
}
