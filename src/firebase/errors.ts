import { FirebaseError } from 'firebase/app';
import { auth } from './client';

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
  path: string | null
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
        })) ?? [],
    },
    operationType,
    path,
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

export function unwrapFirestoreMessage(error: unknown, fallback: string): string {
  if (error instanceof FirebaseError) {
    if (error.code === 'permission-denied') {
      return 'アクセス権限がありません。再ログインしてお試しください。';
    }
    if (error.code === 'unavailable') {
      return 'ネットワークに接続できません。通信状態を確認してください。';
    }
    return error.message || fallback;
  }
  if (error instanceof Error) {
    try {
      const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'アクセス権限がありません。再ログインしてお試しください。';
        }
        if (parsed.error.toLowerCase().includes('unavailable')) {
          return 'ネットワークに接続できません。通信状態を確認してください。';
        }
        return parsed.error;
      }
    } catch {
      // plain Error message
    }
    return error.message || fallback;
  }
  return fallback;
}
