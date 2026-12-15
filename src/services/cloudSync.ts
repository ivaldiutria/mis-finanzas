import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { INITIAL_WALLETS } from '../data/defaultData';
import { AppDataSchema, NavigationSection, Transaction } from '../types/finance';
import { validarYNormalizarRespaldo } from '../utils/storage';

export interface CloudVaultSnapshot {
  isEmpty: boolean;
  appData: AppDataSchema | null;
  favoriteSections: NavigationSection[] | null;
  sliceHashes: Map<string, string>;
  sliceKeys: Set<string>;
  latestUpdatedAtMs: number;
}

interface PreparedSlice {
  sliceKey: string;
  payload: Record<string, unknown>;
  itemCount?: number;
  hash: string;
}

const TXN_CHUNK_SIZE = 300;
const FIRESTORE_BATCH_LIMIT = 400;

/**
 * Recursively strips `undefined` properties and converts non-finite numbers to `null`
 * so native Firestore Maps and Lists never fail serialization.
 */
export function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined) {
    return null as T;
  }
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : null) as T;
  }
  if (
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return null as T;
}

function canonicalizeForHash(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeForHash(item));
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(obj).sort();
    for (const k of keys) {
      if (obj[k] !== undefined) {
        sorted[k] = canonicalizeForHash(obj[k]);
      }
    }
    return sorted;
  }
  return value;
}

function stableHash(value: unknown): string {
  return JSON.stringify(canonicalizeForHash(value));
}

/**
 * Determines whether the browser currently holds real/customized financial data
 * vs. a brand-new default empty state.
 */
export function hasSubstantialLocalData(data: AppDataSchema): boolean {
  if ((data.transactions?.length || 0) > 0) return true;
  if ((data.savings?.length || 0) > 0) return true;
  if ((data.savingsGoals?.length || 0) > 0) return true;
  if ((data.budgets?.length || 0) > 0) return true;
  if ((data.debts?.length || 0) > 0) return true;
  if ((data.creditPurchases?.length || 0) > 0) return true;
  if ((data.creditLineLimits?.length || 0) > 0) return true;
  if ((data.p2pOperations?.length || 0) > 0) return true;
  if ((data.p2pContacts?.length || 0) > 0) return true;
  if ((data.subscriptions?.length || 0) > 0) return true;
  if ((data.appCredits?.length || 0) > 0) return true;
  if ((data.marketLists?.length || 0) > 0) return true;
  if ((data.walletTransfers?.length || 0) > 0) return true;
  if ((data.assets?.length || 0) > 0) return true;
  if ((data.plants?.length || 0) > 0) return true;
  if ((data.tasks?.length || 0) > 0) return true;
  if ((data.wishlist?.length || 0) > 0) return true;
  if ((data.romanceFund?.movements?.length || 0) > 0) return true;
  if ((data.settings?.startingBalanceUsd || 0) !== 0) return true;
  if ((data.wallets?.length || 0) !== INITIAL_WALLETS.length) return true;
  if (
    data.wallets?.some(
      (w) =>
        (w.initialBalanceUsd || 0) !== 0 || (w.initialBalanceVes || 0) !== 0
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Shards `AppDataSchema` + `favoriteSections` into normalized domain slices under `users/{uid}/vault/{sliceId}`
 * keeping every Firestore document well below the 1 MB limit and avoiding unnecessary writes.
 */
export function buildVaultSlices(
  appData: AppDataSchema,
  favoriteSections: NavigationSection[]
): Map<string, PreparedSlice> {
  const slices = new Map<string, PreparedSlice>();

  const addObjectSlice = (sliceKey: string, rawObj: unknown) => {
    const cleanPayload = sanitizeForFirestore({ data: rawObj }) as Record<
      string,
      unknown
    >;
    slices.set(sliceKey, {
      sliceKey,
      payload: cleanPayload,
      hash: stableHash(cleanPayload),
    });
  };

  const addArraySlice = (sliceKey: string, rawArr: unknown[]) => {
    const cleanItems = sanitizeForFirestore(rawArr) as unknown[];
    const cleanPayload = { items: cleanItems };
    slices.set(sliceKey, {
      sliceKey,
      payload: cleanPayload,
      itemCount: cleanItems.length,
      hash: stableHash(cleanPayload),
    });
  };

  addObjectSlice('meta', {
    schemaVersion: appData.schemaVersion,
    exportedAt: appData.exportedAt || null,
  });
  addObjectSlice('settings', appData.settings);
  addArraySlice('wallets', appData.wallets || []);
  addArraySlice('categories', appData.categories || []);
  addArraySlice('savings', appData.savings || []);
  addArraySlice('savingsGoals', appData.savingsGoals || []);
  addArraySlice('budgets', appData.budgets || []);
  addArraySlice('debts', appData.debts || []);
  addArraySlice('rateHistory', appData.rateHistory || []);
  addArraySlice('wishlist', appData.wishlist || []);
  addArraySlice('creditPurchases', appData.creditPurchases || []);
  addArraySlice('creditLineLimits', appData.creditLineLimits || []);
  addArraySlice('p2pOperations', appData.p2pOperations || []);
  addArraySlice('p2pContacts', appData.p2pContacts || []);
  addArraySlice('subscriptions', appData.subscriptions || []);
  addArraySlice('appCredits', appData.appCredits || []);
  addArraySlice('marketLists', appData.marketLists || []);
  addArraySlice('walletTransfers', appData.walletTransfers || []);
  addArraySlice('assets', appData.assets || []);
  addObjectSlice('romanceFund', appData.romanceFund || null);
  addObjectSlice('weeklyMenu', appData.weeklyMenu || null);
  addArraySlice('plants', appData.plants || []);
  addArraySlice('tasks', appData.tasks || []);
  addArraySlice('unlockedAchievements', appData.unlockedAchievements || []);
  addObjectSlice('preferences', { favoriteSections });

  // Shard transactions by year and 300-item chunks so historical years aren't rewritten on new entries
  const txnsByYear = new Map<string, Transaction[]>();
  for (const txn of appData.transactions || []) {
    const rawYear = typeof txn.date === 'string' ? txn.date.slice(0, 4) : '';
    const yearKey = /^\d{4}$/.test(rawYear) ? rawYear : 'other';
    const arr = txnsByYear.get(yearKey);
    if (arr) {
      arr.push(txn);
    } else {
      txnsByYear.set(yearKey, [txn]);
    }
  }

  for (const [yearKey, yearTxns] of txnsByYear.entries()) {
    const sorted = [...yearTxns].sort((a, b) => a.id.localeCompare(b.id));
    for (let i = 0; i < sorted.length; i += TXN_CHUNK_SIZE) {
      const chunkIndex = Math.floor(i / TXN_CHUNK_SIZE);
      const chunkSliceKey = `txns_${yearKey}_${chunkIndex}`;
      addArraySlice(chunkSliceKey, sorted.slice(i, i + TXN_CHUNK_SIZE));
    }
  }

  return slices;
}

export function reconstructFromVaultDocs(
  docsData: Array<{
    id: string;
    sliceKey: string;
    payload: Record<string, unknown>;
    updatedAtMs?: number;
  }>
): CloudVaultSnapshot {
  const sliceHashes = new Map<string, string>();
  const sliceKeys = new Set<string>();
  let latestUpdatedAtMs = 0;

  if (docsData.length === 0) {
    return {
      isEmpty: true,
      appData: null,
      favoriteSections: null,
      sliceHashes,
      sliceKeys,
      latestUpdatedAtMs: 0,
    };
  }

  const rawMap = new Map<string, Record<string, unknown>>();
  const txnChunks: Transaction[] = [];

  for (const d of docsData) {
    sliceKeys.add(d.id);
    sliceHashes.set(d.id, stableHash(d.payload));
    if (d.updatedAtMs && d.updatedAtMs > latestUpdatedAtMs) {
      latestUpdatedAtMs = d.updatedAtMs;
    }
    rawMap.set(d.id, d.payload);

    if (d.id.startsWith('txns_') && Array.isArray(d.payload?.items)) {
      for (const item of d.payload.items) {
        if (item && typeof item === 'object') {
          txnChunks.push(item as Transaction);
        }
      }
    }
  }

  const metaObj = (rawMap.get('meta')?.data as Record<string, unknown>) || {};
  const settingsObj = rawMap.get('settings')?.data;
  const categoriesArr = rawMap.get('categories')?.items;
  const walletsArr = rawMap.get('wallets')?.items;

  if (!settingsObj || !Array.isArray(categoriesArr)) {
    return {
      isEmpty: true,
      appData: null,
      favoriteSections: null,
      sliceHashes,
      sliceKeys,
      latestUpdatedAtMs,
    };
  }

  // Deduplicate transactions across chunks if any
  const seenTxnIds = new Set<string>();
  const mergedTxns: Transaction[] = [];
  for (const t of txnChunks) {
    if (t && typeof t.id === 'string' && !seenTxnIds.has(t.id)) {
      seenTxnIds.add(t.id);
      mergedTxns.push(t);
    }
  }

  const assembledRaw: Record<string, unknown> = {
    schemaVersion:
      typeof metaObj.schemaVersion === 'number' ? metaObj.schemaVersion : 1,
    exportedAt:
      typeof metaObj.exportedAt === 'string' ? metaObj.exportedAt : undefined,
    settings: settingsObj,
    wallets: Array.isArray(walletsArr) ? walletsArr : [],
    categories: categoriesArr,
    transactions: mergedTxns,
    savings: rawMap.get('savings')?.items || [],
    savingsGoals: rawMap.get('savingsGoals')?.items || [],
    budgets: rawMap.get('budgets')?.items || [],
    debts: rawMap.get('debts')?.items || [],
    rateHistory: rawMap.get('rateHistory')?.items || [],
    wishlist: rawMap.get('wishlist')?.items || [],
    creditPurchases: rawMap.get('creditPurchases')?.items || [],
    creditLineLimits: rawMap.get('creditLineLimits')?.items || [],
    p2pOperations: rawMap.get('p2pOperations')?.items || [],
    p2pContacts: rawMap.get('p2pContacts')?.items || [],
    subscriptions: rawMap.get('subscriptions')?.items || [],
    appCredits: rawMap.get('appCredits')?.items || [],
    marketLists: rawMap.get('marketLists')?.items || [],
    walletTransfers: rawMap.get('walletTransfers')?.items || [],
    assets: rawMap.get('assets')?.items || [],
    romanceFund: rawMap.get('romanceFund')?.data || undefined,
    weeklyMenu: rawMap.get('weeklyMenu')?.data || undefined,
    plants: rawMap.get('plants')?.items || [],
    tasks: rawMap.get('tasks')?.items || [],
    unlockedAchievements: rawMap.get('unlockedAchievements')?.items || [],
  };

  const normalized = validarYNormalizarRespaldo(assembledRaw);

  const prefData = rawMap.get('preferences')?.data as
    | { favoriteSections?: unknown }
    | undefined;
  const favs =
    prefData && Array.isArray(prefData.favoriteSections)
      ? (prefData.favoriteSections.filter(
          (item) => typeof item === 'string'
        ) as NavigationSection[])
      : null;

  return {
    isEmpty: false,
    appData: normalized,
    favoriteSections: favs,
    sliceHashes,
    sliceKeys,
    latestUpdatedAtMs,
  };
}

export async function ensureUserProfile(
  user: User,
  schemaVersion: number
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  const safeEmail = (user.email || '').trim().slice(0, 254);
  const safeDisplayName = user.displayName
    ? user.displayName.trim().slice(0, 120)
    : null;
  const safePhotoUrl = user.photoURL ? user.photoURL.trim().slice(0, 512) : null;

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        uid: user.uid,
        email: safeEmail,
        displayName: safeDisplayName,
        photoURL: safePhotoUrl,
        schemaVersion,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    return;
  }

  const existing = snap.data();
  const needsUpdate =
    existing.email !== safeEmail ||
    (existing.displayName ?? null) !== safeDisplayName ||
    (existing.photoURL ?? null) !== safePhotoUrl ||
    existing.schemaVersion !== schemaVersion;

  if (needsUpdate) {
    try {
      await updateDoc(ref, {
        email: safeEmail,
        displayName: safeDisplayName,
        photoURL: safePhotoUrl,
        schemaVersion,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }
}

export async function fetchCloudVaultSnapshot(
  uid: string
): Promise<CloudVaultSnapshot> {
  const path = `users/${uid}/vault`;
  const vaultCol = collection(db, 'users', uid, 'vault');
  const q = query(vaultCol, where('ownerId', '==', uid));

  let querySnap;
  try {
    querySnap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const docsData = querySnap.docs.map((docSnap) => {
    const d = docSnap.data();
    const updatedAtMs =
      d.updatedAt && typeof d.updatedAt.toMillis === 'function'
        ? d.updatedAt.toMillis()
        : 0;
    return {
      id: docSnap.id,
      sliceKey: typeof d.sliceKey === 'string' ? d.sliceKey : docSnap.id,
      payload: (d.payload || {}) as Record<string, unknown>,
      updatedAtMs,
    };
  });

  return reconstructFromVaultDocs(docsData);
}

export async function syncSlicesToFirestore(
  uid: string,
  appData: AppDataSchema,
  favoriteSections: NavigationSection[],
  prevHashes: Map<string, string>,
  prevKeys: Set<string>
): Promise<{
  nextHashes: Map<string, string>;
  nextKeys: Set<string>;
  writtenCount: number;
  deletedCount: number;
}> {
  const targetSlices = buildVaultSlices(appData, favoriteSections);
  const ops: Array<
    | { type: 'set'; slice: PreparedSlice }
    | { type: 'delete'; sliceKey: string }
  > = [];

  for (const [key, slice] of targetSlices.entries()) {
    if (prevHashes.get(key) !== slice.hash) {
      ops.push({ type: 'set', slice });
    }
  }

  for (const oldKey of prevKeys) {
    if (!targetSlices.has(oldKey)) {
      ops.push({ type: 'delete', sliceKey: oldKey });
    }
  }

  if (ops.length === 0) {
    return {
      nextHashes: prevHashes,
      nextKeys: prevKeys,
      writtenCount: 0,
      deletedCount: 0,
    };
  }

  // Ensure serverTimestamp advances on pure deletes by touching meta if no set ops exist
  const hasAnySetOp = ops.some((op) => op.type === 'set');
  if (!hasAnySetOp) {
    const metaSlice = targetSlices.get('meta');
    if (metaSlice) {
      ops.push({ type: 'set', slice: metaSlice });
    }
  }

  let writtenCount = 0;
  let deletedCount = 0;

  for (let i = 0; i < ops.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = ops.slice(i, i + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(db);

    for (const op of chunk) {
      if (op.type === 'set') {
        const ref = doc(db, 'users', uid, 'vault', op.slice.sliceKey);
        const docBody: Record<string, unknown> = {
          ownerId: uid,
          sliceKey: op.slice.sliceKey,
          payload: op.slice.payload,
          updatedAt: serverTimestamp(),
        };
        if (typeof op.slice.itemCount === 'number') {
          docBody.itemCount = Math.trunc(op.slice.itemCount);
        }
        batch.set(ref, docBody);
        writtenCount += 1;
      } else {
        const ref = doc(db, 'users', uid, 'vault', op.sliceKey);
        batch.delete(ref);
        deletedCount += 1;
      }
    }

    const batchPath = `users/${uid}/vault`;
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, batchPath);
    }
  }

  const nextHashes = new Map<string, string>();
  const nextKeys = new Set<string>();
  for (const [k, s] of targetSlices.entries()) {
    nextHashes.set(k, s.hash);
    nextKeys.add(k);
  }

  return {
    nextHashes,
    nextKeys,
    writtenCount,
    deletedCount,
  };
}

export function subscribeCloudVault(
  uid: string,
  onRemoteSnapshot: (snapshot: CloudVaultSnapshot) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}/vault`;
  const vaultCol = collection(db, 'users', uid, 'vault');
  const q = query(vaultCol, where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (querySnap) => {
      if (querySnap.metadata.hasPendingWrites) {
        return;
      }
      try {
        const docsData = querySnap.docs.map((docSnap) => {
          const d = docSnap.data();
          const updatedAtMs =
            d.updatedAt && typeof d.updatedAt.toMillis === 'function'
              ? d.updatedAt.toMillis()
              : 0;
          return {
            id: docSnap.id,
            sliceKey: typeof d.sliceKey === 'string' ? d.sliceKey : docSnap.id,
            payload: (d.payload || {}) as Record<string, unknown>,
            updatedAtMs,
          };
        });
        const reconstructed = reconstructFromVaultDocs(docsData);
        onRemoteSnapshot(reconstructed);
      } catch (err) {
        onError(err);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}
