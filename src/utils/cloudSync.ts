import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutFirebase,
} from '../firebase.ts';
import {
  DEFAULT_BRANCH_ID,
  DEFAULT_MERCHANT_ID,
  DEFAULT_PDF_SETTINGS,
  DEFAULT_RECEIPT_SETTINGS,
  DEFAULT_ROLE_PERMISSIONS,
  type CategoryItem,
  type MerchantAccount,
  type PayLaterOrder,
  type PdfExportSettings,
  type ProductItem,
  type ProductPromotion,
  type ProductRecipe,
  type ProductTransaction,
  type ReceiptSettings,
  type RolePermissionsMap,
  type StaffMember,
  type StaffRole,
} from '../data/masterDataStore.ts';
import {generateSaltHex, hashSecretWithSalt} from './passwordHash.ts';

export interface CloudWorkspaceMeta {
  id: string;
  name: string;
  ownerUid: string;
  ownerEmail: string;
  shareCode: string;
  allowCodeJoin: boolean;
}

export interface CloudMembershipMeta {
  uid: string;
  workspaceId: string;
  email: string;
  displayName: string;
  role: StaffRole;
  staffId: string;
  isActive: boolean;
}

export type CloudSyncStatus =
  | 'offline'
  | 'unauthenticated'
  | 'no-workspace'
  | 'connecting'
  | 'syncing'
  | 'synced'
  | 'error';

export interface CloudInviteTarget {
  workspaceId?: string;
  shareCode?: string;
  inviteId?: string;
}

const ACTIVE_WORKSPACE_STORAGE_KEY = 'epos_cloud_workspace_id_v1';
const MAX_SMALL_DATA_URL_LEN = 48000;

export function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

function clampNonNegNum(val: unknown, maxVal: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(maxVal, Math.max(0, val));
}

function generateShareCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = 'EPOS-';
  for (let i = 0; i < buf.length; i++) {
    code += alphabet[buf[i] % alphabet.length];
  }
  return code;
}

function compactDataUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.length <= MAX_SMALL_DATA_URL_LEN ? val : '';
}

function stripUndefinedDeep<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return input;
}

export function sanitizePdfSettingsForCloud(
  settings: PdfExportSettings,
): PdfExportSettings {
  const cleanTemplates = (list: PdfExportSettings['weeklyTemplates']) =>
    (list ?? []).slice(0, 15).map((tpl) => ({
      ...tpl,
      imageDataUrl: compactDataUrl(tpl.imageDataUrl),
      columns: (tpl.columns ?? []).slice(0, 20),
    }));

  const cleanRoleSignatures = {...settings.roleSignatures};
  (['owner', 'manager', 'admin', 'kasir'] as const).forEach((role) => {
    const sig = cleanRoleSignatures[role];
    if (sig) {
      cleanRoleSignatures[role] = {
        ...sig,
        signatureDataUrl: compactDataUrl(sig.signatureDataUrl),
      };
    }
  });

  const cleanAccountSignatures: PdfExportSettings['accountSignatures'] = {};
  if (settings.accountSignatures) {
    Object.entries(settings.accountSignatures)
      .slice(0, 25)
      .forEach(([k, sig]) => {
        cleanAccountSignatures[k] = {
          ...sig,
          signatureDataUrl: compactDataUrl(sig.signatureDataUrl),
        };
      });
  }

  return stripUndefinedDeep({
    ...settings,
    storeName: clampStr(settings.storeName, 120),
    storeAddress: clampStr(settings.storeAddress, 240),
    storeLogoDataUrl: compactDataUrl(settings.storeLogoDataUrl),
    headerTitle: clampStr(settings.headerTitle, 140),
    headerSubtitle: clampStr(settings.headerSubtitle, 200),
    footerNote: clampStr(settings.footerNote, 240),
    exportFileName: clampStr(settings.exportFileName ?? '', 120),
    customTemplateDataUrl: compactDataUrl(settings.customTemplateDataUrl),
    roleSignatures: cleanRoleSignatures,
    accountSignatures: cleanAccountSignatures,
    weeklyTemplate: settings.weeklyTemplate
      ? {
          ...settings.weeklyTemplate,
          imageDataUrl: compactDataUrl(settings.weeklyTemplate.imageDataUrl),
        }
      : null,
    monthlyTemplate: settings.monthlyTemplate
      ? {
          ...settings.monthlyTemplate,
          imageDataUrl: compactDataUrl(settings.monthlyTemplate.imageDataUrl),
        }
      : null,
    weeklyTemplates: cleanTemplates(settings.weeklyTemplates),
    monthlyTemplates: cleanTemplates(settings.monthlyTemplates),
  });
}

function serializeMerchantPayload(workspaceId: string, m: MerchantAccount) {
  const id = sanitizeDocId(m.id, 'merchant');
  return stripUndefinedDeep({
    id,
    workspaceId,
    name: clampStr(m.name.trim() || 'Toko E·POS', 120),
    code: clampStr(m.code.trim() || 'EPOS', 40),
    isActive: m.isActive !== false,
    disabledProductIds: (m.disabledProductIds ?? [])
      .slice(0, 500)
      .map((pid) => clampStr(pid, 128)),
    branches: (m.branches ?? []).slice(0, 50).map((b) => ({
      id: sanitizeDocId(b.id, 'branch'),
      name: clampStr(b.name || 'Cabang', 120),
      address: clampStr(b.address ?? '', 240),
      isActive: b.isActive !== false,
      disabledProductIds: (b.disabledProductIds ?? [])
        .slice(0, 500)
        .map((pid) => clampStr(pid, 128)),
      createdAt: clampStr(b.createdAt || new Date().toISOString(), 64),
    })),
  });
}

function serializeCategoryPayload(workspaceId: string, c: CategoryItem) {
  const id = sanitizeDocId(c.id, 'cat');
  return {
    id,
    workspaceId,
    name: clampStr(c.name.trim() || 'Kategori', 120),
    description: clampStr(c.description ?? '', 400),
  };
}

function serializeProductPayload(workspaceId: string, p: ProductItem) {
  const id = sanitizeDocId(p.id, 'prod');
  const unitType: NonNullable<ProductItem['unitType']> =
    p.unitType === 'gram' ||
    p.unitType === 'kg' ||
    p.unitType === 'ml' ||
    p.unitType === 'liter'
      ? p.unitType
      : 'pcs';
  return {
    id,
    workspaceId,
    name: clampStr(p.name.trim() || 'Produk', 160),
    categoryId: clampStr(p.categoryId ?? '', 128),
    price: clampNonNegNum(p.price, 1_000_000_000, 0),
    stock: clampNonNegNum(p.stock, 100_000_000, 0),
    unitType,
    isActive: p.isActive !== false,
    priceHistory: (p.priceHistory ?? []).slice(-100).map((entry) => ({
      id: clampStr(entry.id, 128),
      oldPrice: clampNonNegNum(entry.oldPrice, 1_000_000_000, 0),
      newPrice: clampNonNegNum(entry.newPrice, 1_000_000_000, 0),
      changedAt: clampStr(entry.changedAt, 64),
    })),
  };
}

function serializeTransactionPayload(
  workspaceId: string,
  t: ProductTransaction,
  createdByUid: string,
) {
  const id = sanitizeDocId(t.id, 'trx');
  const type: ProductTransaction['type'] =
    t.type === 'masuk' || t.type === 'keluar' || t.type === 'batal'
      ? t.type
      : 'keluar';
  const prevType: 'masuk' | 'keluar' | '' =
    t.previousType === 'masuk' || t.previousType === 'keluar'
      ? t.previousType
      : '';
  return {
    id,
    workspaceId,
    productId: sanitizeDocId(t.productId, 'prod'),
    type,
    qty: Math.max(0.0001, clampNonNegNum(t.qty, 10_000_000, 1)),
    date: clampStr(t.date || new Date().toISOString(), 64),
    note: clampStr(t.note ?? '', 400),
    refCode: clampStr(t.refCode || id.slice(0, 12), 64),
    originalRefCode: clampStr(t.originalRefCode ?? '', 64),
    previousType: prevType,
    originalNote: clampStr(t.originalNote ?? '', 400),
    createdByUid: sanitizeDocId(createdByUid, 'user'),
  };
}

function serializePayLaterPayload(workspaceId: string, o: PayLaterOrder) {
  const id = sanitizeDocId(o.id, 'order');
  return {
    id,
    workspaceId,
    customerName: clampStr(o.customerName.trim() || '-', 120),
    items: (o.items ?? []).slice(0, 100).map((item) => ({
      productId: clampStr(item.productId, 128),
      productName: clampStr(item.productName, 160),
      price: clampNonNegNum(item.price, 1_000_000_000, 0),
      qty: Math.max(0.0001, clampNonNegNum(item.qty, 10_000_000, 1)),
    })),
    refCode: clampStr(o.refCode || `BN-${id.slice(0, 6)}`, 64),
    createdAtIso: clampStr(o.createdAt || new Date().toISOString(), 64),
  };
}

function serializePromotionPayload(workspaceId: string, p: ProductPromotion) {
  const id = sanitizeDocId(p.id, 'promo');
  const scheduleMode: ProductPromotion['scheduleMode'] =
    p.scheduleMode === 'date-range' ? 'date-range' : 'event';
  const discountType: ProductPromotion['discountType'] =
    p.discountType === 'fixed' ? 'fixed' : 'percent';
  const targetType: ProductPromotion['targetType'] =
    p.targetType === 'products' || p.targetType === 'categories'
      ? p.targetType
      : 'all';
  return {
    id,
    workspaceId,
    name: clampStr(p.name.trim() || 'Promo', 120),
    scheduleMode,
    eventPresetId: clampStr(p.eventPresetId ?? '', 64),
    eventName: clampStr(p.eventName ?? '', 120),
    startDate: clampStr(p.startDate ?? '', 32),
    endDate: clampStr(p.endDate ?? '', 32),
    startTime: clampStr(p.startTime ?? '', 16),
    endTime: clampStr(p.endTime ?? '', 16),
    discountType,
    discountValue: clampNonNegNum(p.discountValue, 1_000_000_000, 0),
    targetType,
    targetProductIds: (p.targetProductIds ?? [])
      .slice(0, 300)
      .map((pid) => clampStr(pid, 128)),
    targetCategoryIds: (p.targetCategoryIds ?? [])
      .slice(0, 100)
      .map((cid) => clampStr(cid, 128)),
    merchantId: clampStr(p.merchantId ?? 'all', 128),
    branchId: clampStr(p.branchId ?? 'all', 128),
    isActive: p.isActive !== false,
  };
}

function serializeRecipePayload(workspaceId: string, r: ProductRecipe) {
  const id = sanitizeDocId(r.id, 'recipe');
  return {
    id,
    workspaceId,
    targetProductId: sanitizeDocId(r.targetProductId, 'prod'),
    name: clampStr(r.name.trim() || 'Recipe', 140),
    yieldQty: Math.max(0.001, clampNonNegNum(r.yieldQty, 100_000, 1)),
    ingredients: (r.ingredients ?? []).slice(0, 100).map((ing) => ({
      id: clampStr(ing.id, 128),
      ingredientProductId: clampStr(ing.ingredientProductId, 128),
      qty: clampNonNegNum(ing.qty, 100_000, 0),
      unit: ing.unit ?? 'pcs',
    })),
    notes: clampStr(r.notes ?? '', 500),
    autoDeductStock: r.autoDeductStock !== false,
    isActive: r.isActive !== false,
  };
}

async function serializeStaffPayloads(
  workspaceId: string,
  member: StaffMember,
): Promise<{
  roster: {
    id: string;
    workspaceId: string;
    name: string;
    role: StaffRole;
    merchantId: string;
    assignedBranchId: string;
    isActive: boolean;
    hasPassword: boolean;
    passwordHash: string;
    passwordSalt: string;
    hasPin: boolean;
    pinHash: string;
  };
  priv: {
    id: string;
    workspaceId: string;
    staffId: string;
    phone: string;
    email: string;
  };
}> {
  const id = sanitizeDocId(member.id, 'staff');
  const salt = member.passwordSalt || generateSaltHex(12);
  let passwordHash = member.passwordHash || '';
  const hasPassword = Boolean(
    (member.password && member.password.length > 0) ||
      passwordHash.length > 0 ||
      member.hasPassword,
  );
  if (member.password && member.password.length > 0) {
    passwordHash = await hashSecretWithSalt(member.password, salt);
  }
  let pinHash = member.pinHash || '';
  const hasPin = Boolean(
    (member.pin && member.pin.length > 0) || pinHash.length > 0 || member.hasPin,
  );
  if (member.pin && member.pin.length > 0) {
    pinHash = await hashSecretWithSalt(member.pin, salt);
  }

  return {
    roster: {
      id,
      workspaceId,
      name: clampStr(member.name.trim() || 'Staff', 120),
      role: member.role,
      merchantId: clampStr(member.merchantId ?? '', 128),
      assignedBranchId: clampStr(member.assignedBranchId ?? '', 128),
      isActive: member.role === 'owner' ? true : member.isActive !== false,
      hasPassword,
      passwordHash: clampStr(passwordHash, 128),
      passwordSalt: clampStr(hasPassword || hasPin ? salt : '', 64),
      hasPin,
      pinHash: clampStr(pinHash, 128),
    },
    priv: {
      id,
      workspaceId,
      staffId: id,
      phone: clampStr(member.phone ?? '', 40),
      email: clampStr(member.email ?? '', 200),
    },
  };
}

function buildUpdateFields<T extends Record<string, unknown>>(
  obj: T,
  allowedKeys: ReadonlyArray<keyof T>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    out[key as string] = obj[key];
  }
  out.updatedAt = serverTimestamp();
  return out;
}

async function commitBatchedOps(
  ops: Array<(batch: WriteBatch) => void>,
  opPath: string,
) {
  const CHUNK_SIZE = 320;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const apply of chunk) {
      apply(batch);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, opPath);
    }
  }
}

export function readUrlCloudInvite(): CloudInviteTarget | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const ws = params.get('ws')?.trim() || '';
    const code = params.get('code')?.trim().toUpperCase() || '';
    const invite = params.get('invite')?.trim() || '';
    if (!ws && !code && !invite) return null;
    return {
      workspaceId: ws || undefined,
      shareCode: code || undefined,
      inviteId: invite || undefined,
    };
  } catch {
    return null;
  }
}

export function buildWorkspaceShareUrl(shareCode: string, workspaceId?: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('code', shareCode);
  if (workspaceId) {
    url.searchParams.set('ws', workspaceId);
  }
  return url.toString();
}

export interface StoreBindings {
  categories: CategoryItem[];
  setCategories: React.Dispatch<React.SetStateAction<CategoryItem[]>>;
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  transactions: ProductTransaction[];
  setTransactions: React.Dispatch<React.SetStateAction<ProductTransaction[]>>;
  payLaterOrders: PayLaterOrder[];
  setPayLaterOrders: React.Dispatch<React.SetStateAction<PayLaterOrder[]>>;
  homeProductOrder: string[];
  setHomeProductOrder: React.Dispatch<React.SetStateAction<string[]>>;
  pdfSettings: PdfExportSettings;
  setPdfSettings: React.Dispatch<React.SetStateAction<PdfExportSettings>>;
  staffList: StaffMember[];
  setStaffList: React.Dispatch<React.SetStateAction<StaffMember[]>>;
  merchants: MerchantAccount[];
  setMerchants: React.Dispatch<React.SetStateAction<MerchantAccount[]>>;
  rolePermissions: RolePermissionsMap;
  setRolePermissions: React.Dispatch<React.SetStateAction<RolePermissionsMap>>;
  promotions: ProductPromotion[];
  setPromotions: React.Dispatch<React.SetStateAction<ProductPromotion[]>>;
  recipes: ProductRecipe[];
  setRecipes: React.Dispatch<React.SetStateAction<ProductRecipe[]>>;
  receiptSettings: ReceiptSettings;
  setReceiptSettings: React.Dispatch<React.SetStateAction<ReceiptSettings>>;
  activeStaffId: string;
  setActiveStaffId: React.Dispatch<React.SetStateAction<string>>;
  activeMerchantId: string;
  setActiveMerchantId: React.Dispatch<React.SetStateAction<string>>;
  activeBranchId: string;
  setActiveBranchId: React.Dispatch<React.SetStateAction<string>>;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function useCloudWorkspaceSync(store: StoreBindings) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [workspaceMeta, setWorkspaceMeta] = useState<CloudWorkspaceMeta | null>(null);
  const [membership, setMembership] = useState<CloudMembershipMeta | null>(null);
  const [status, setStatus] = useState<CloudSyncStatus>('unauthenticated');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const storeRef = useRef(store);
  storeRef.current = store;

  // Snapshot fingerprints & known IDs per domain so remote hydrations never echo back as writes
  const fingerprintsRef = useRef<Record<string, Map<string, string>>>({
    merchants: new Map(),
    categories: new Map(),
    products: new Map(),
    transactions: new Map(),
    payLaterOrders: new Map(),
    promotions: new Map(),
    recipes: new Map(),
    staff: new Map(),
    staffPrivate: new Map(),
    config: new Map(),
  });
  const knownIdsRef = useRef<Record<string, Set<string>>>({
    merchants: new Set(),
    categories: new Set(),
    products: new Set(),
    transactions: new Set(),
    payLaterOrders: new Set(),
    promotions: new Set(),
    recipes: new Set(),
    staff: new Set(),
    staffPrivate: new Set(),
    config: new Set(),
  });
  const txCreatorsRef = useRef<Map<string, string>>(new Map());
  const hydratedDomainsRef = useRef<Set<string>>(new Set());
  const [remoteHydrationCount, setRemoteHydrationCount] = useState(0);

  const resetSyncTracking = useCallback(() => {
    Object.values(fingerprintsRef.current).forEach((m) => m.clear());
    Object.values(knownIdsRef.current).forEach((s) => s.clear());
    txCreatorsRef.current.clear();
    hydratedDomainsRef.current.clear();
  }, []);

  useEffect(() => {
    try {
      if (activeWorkspaceId) {
        localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, activeWorkspaceId);
      } else {
        localStorage.removeItem(ACTIVE_WORKSPACE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [activeWorkspaceId]);

  const ensureUserDoc = useCallback(async (user: User, preferredWorkspaceId?: string) => {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    if (!snap.exists()) {
      const nextWs = preferredWorkspaceId ?? '';
      try {
        await setDoc(userRef, {
          uid: user.uid,
          email: clampStr(user.email ?? '', 200),
          displayName: clampStr(user.displayName ?? user.email ?? 'Pengguna', 120),
          activeWorkspaceId: nextWs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
      return nextWs;
    }

    const data = snap.data() as {activeWorkspaceId?: string};
    const resolvedWs =
      preferredWorkspaceId !== undefined
        ? preferredWorkspaceId
        : typeof data.activeWorkspaceId === 'string'
          ? data.activeWorkspaceId
          : '';

    if (preferredWorkspaceId !== undefined && preferredWorkspaceId !== data.activeWorkspaceId) {
      try {
        await updateDoc(userRef, {
          email: clampStr(user.email ?? '', 200),
          displayName: clampStr(user.displayName ?? user.email ?? 'Pengguna', 120),
          activeWorkspaceId: resolvedWs,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    }
    return resolvedWs;
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        resetSyncTracking();
        setWorkspaceMeta(null);
        setMembership(null);
        setStatus('unauthenticated');
        return;
      }
      if (!user.emailVerified) {
        setStatus('error');
        return;
      }

      try {
        const userRef = doc(db, 'users', user.uid);
        let snap;
        try {
          snap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
        if (snap.exists()) {
          const data = snap.data() as {activeWorkspaceId?: string};
          if (data.activeWorkspaceId) {
            setActiveWorkspaceId(data.activeWorkspaceId);
            setStatus('connecting');
            return;
          }
        }
        // Fallback: check if user owns a workspace directly
        try {
          const ownedQ = query(
            collection(db, 'workspaces'),
            where('ownerUid', '==', user.uid),
            limit(3),
          );
          const ownedSnap = await getDocs(ownedQ);
          if (!ownedSnap.empty) {
            const firstWsId = ownedSnap.docs[0].id;
            await ensureUserDoc(user, firstWsId);
            setActiveWorkspaceId(firstWsId);
            setStatus('connecting');
            return;
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'workspaces');
        }

        await ensureUserDoc(user, '');
        setActiveWorkspaceId('');
        setStatus('no-workspace');
      } catch (err) {
        console.error(err);
        setStatus('error');
      }
    });
    return unsubscribe;
  }, [ensureUserDoc, resetSyncTracking]);

  // Helper to upload local store data into a newly created workspace
  const pushAllLocalDataToWorkspace = useCallback(
    async (wsId: string, uid: string) => {
      const s = storeRef.current;
      const ops: Array<(batch: WriteBatch) => void> = [];
      const fp = fingerprintsRef.current;
      const known = knownIdsRef.current;

      const enqueueCreate = (
        domain: string,
        subPath: string,
        docId: string,
        payload: Record<string, unknown>,
      ) => {
        fp[domain].set(docId, JSON.stringify(payload));
        known[domain].add(docId);
        ops.push((batch) => {
          batch.set(doc(db, 'workspaces', wsId, subPath, docId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      };

      const sourceMerchants =
        s.merchants.length > 0
          ? s.merchants
          : [
              {
                id: DEFAULT_MERCHANT_ID,
                name: s.pdfSettings.storeName || 'Toko E·POS',
                code: 'EPOS-01',
                isActive: true,
                branches: [
                  {
                    id: DEFAULT_BRANCH_ID,
                    name: 'Cabang Pusat',
                    createdAt: new Date().toISOString(),
                  },
                ],
                createdAt: new Date().toISOString(),
              },
            ];

      for (const m of sourceMerchants.slice(0, 20)) {
        const p = serializeMerchantPayload(wsId, m);
        enqueueCreate('merchants', 'merchants', p.id, p);
      }

      for (const c of s.categories.slice(0, 200)) {
        const p = serializeCategoryPayload(wsId, c);
        enqueueCreate('categories', 'categories', p.id, p);
      }

      for (const prod of s.products.slice(0, 500)) {
        const p = serializeProductPayload(wsId, prod);
        enqueueCreate('products', 'products', p.id, p);
      }

      for (const trx of s.transactions.slice(0, 300)) {
        const p = serializeTransactionPayload(wsId, trx, uid);
        txCreatorsRef.current.set(p.id, uid);
        enqueueCreate('transactions', 'transactions', p.id, p);
      }

      for (const order of s.payLaterOrders.slice(0, 100)) {
        const p = serializePayLaterPayload(wsId, order);
        enqueueCreate('payLaterOrders', 'payLaterOrders', p.id, p);
      }

      for (const promo of s.promotions.slice(0, 100)) {
        const p = serializePromotionPayload(wsId, promo);
        enqueueCreate('promotions', 'promotions', p.id, p);
      }

      for (const rec of s.recipes.slice(0, 200)) {
        const p = serializeRecipePayload(wsId, rec);
        enqueueCreate('recipes', 'recipes', p.id, p);
      }

      for (const member of s.staffList.slice(0, 100)) {
        const {roster, priv} = await serializeStaffPayloads(wsId, member);
        enqueueCreate('staff', 'staff', roster.id, roster);
        enqueueCreate('staffPrivate', 'staffPrivate', priv.id, priv);
        if (
          priv.email &&
          priv.email.includes('@') &&
          roster.role !== 'owner'
        ) {
          const inviteDoc = {
            id: roster.id,
            workspaceId: wsId,
            invitedEmail: priv.email.trim().toLowerCase(),
            role: roster.role,
            staffId: roster.id,
            active: roster.isActive,
            createdByUid: uid,
          };
          ops.push((batch) => {
            batch.set(doc(db, 'workspaces', wsId, 'invites', roster.id), {
              ...inviteDoc,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        }
      }

      const configs: Array<{id: string; payload: Record<string, unknown>}> = [
        {
          id: 'pdfSettings',
          payload: sanitizePdfSettingsForCloud(s.pdfSettings) as unknown as Record<string, unknown>,
        },
        {
          id: 'receiptSettings',
          payload: stripUndefinedDeep(s.receiptSettings) as unknown as Record<string, unknown>,
        },
        {
          id: 'rolePermissions',
          payload: stripUndefinedDeep(s.rolePermissions) as unknown as Record<string, unknown>,
        },
        {
          id: 'homeProductOrder',
          payload: {order: s.homeProductOrder.slice(0, 500)},
        },
      ];

      for (const cfg of configs) {
        const docPayload = {
          id: cfg.id,
          workspaceId: wsId,
          payload: cfg.payload,
        };
        enqueueCreate('config', 'config', cfg.id, docPayload);
      }

      await commitBatchedOps(ops, `workspaces/${wsId}`);
    },
    [],
  );

  const createCloudWorkspace = useCallback(
    async (storeNameInput?: string) => {
      const user = auth.currentUser;
      if (!user) throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
      setBusyAction(true);
      setStatus('syncing');
      try {
        resetSyncTracking();
        const s = storeRef.current;
        const wsId = `ws-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
        const shareCode = generateShareCode();
        const storeName = clampStr(
          (storeNameInput || s.merchants[0]?.name || s.pdfSettings.storeName || 'Toko E·POS').trim(),
          120,
        );
        const ownerStaff =
          s.staffList.find((m) => m.id === s.activeStaffId) ??
          s.staffList.find((m) => m.role === 'owner') ??
          s.staffList[0];

        // Batch 1: Atomic Workspace + Owner Member + ShareCode + User pointer
        const batch1 = writeBatch(db);
        batch1.set(doc(db, 'workspaces', wsId), {
          id: wsId,
          name: storeName,
          ownerUid: user.uid,
          ownerEmail: clampStr(user.email ?? '', 200),
          shareCode,
          allowCodeJoin: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch1.set(doc(db, 'workspaces', wsId, 'members', user.uid), {
          uid: user.uid,
          workspaceId: wsId,
          email: clampStr(user.email ?? '', 200),
          displayName: clampStr(user.displayName ?? ownerStaff?.name ?? 'Owner', 120),
          role: 'owner',
          staffId: sanitizeDocId(ownerStaff?.id ?? 'staff-owner-1', 'staff'),
          joinCode: '',
          inviteId: '',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch1.set(doc(db, 'workspaceCodes', shareCode), {
          shareCode,
          workspaceId: wsId,
          ownerUid: user.uid,
          storeName,
          joinEnabled: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        try {
          await batch1.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `workspaces/${wsId}`);
        }

        await ensureUserDoc(user, wsId);
        // Batch 2+: Push existing local store catalog, staff, transactions, settings
        await pushAllLocalDataToWorkspace(wsId, user.uid);
        hydratedDomainsRef.current = new Set([
          'merchants',
          'categories',
          'products',
          'transactions',
          'payLaterOrders',
          'promotions',
          'recipes',
          'staff',
          'config',
        ]);
        setActiveWorkspaceId(wsId);
        setLastSyncedAt(new Date().toISOString());
        setStatus('synced');
        s.onNotify?.(
          `Toko "${storeName}" tersambung ke Cloud (${shareCode})`,
          'success',
        );
        return {workspaceId: wsId, shareCode};
      } finally {
        setBusyAction(false);
      }
    },
    [ensureUserDoc, pushAllLocalDataToWorkspace, resetSyncTracking],
  );

  const joinCloudWorkspace = useCallback(
    async (target: CloudInviteTarget) => {
      const user = auth.currentUser;
      if (!user) throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
      setBusyAction(true);
      setStatus('connecting');
      try {
        resetSyncTracking();
        let resolvedWsId = target.workspaceId?.trim() || '';
        const cleanedCode = target.shareCode?.trim().toUpperCase() || '';

        if (!resolvedWsId && cleanedCode) {
          const codePath = `workspaceCodes/${cleanedCode}`;
          let codeSnap;
          try {
            codeSnap = await getDoc(doc(db, 'workspaceCodes', cleanedCode));
          } catch (error) {
            handleFirestoreError(error, OperationType.GET, codePath);
          }
          if (!codeSnap.exists()) {
            throw new Error('Kode Toko tidak ditemukan atau sudah tidak berlaku.');
          }
          const codeData = codeSnap.data() as {
            workspaceId: string;
            joinEnabled: boolean;
          };
          if (!codeData.joinEnabled) {
            throw new Error('Kode undangan toko ini sedang dinonaktifkan oleh Owner.');
          }
          resolvedWsId = codeData.workspaceId;
        }

        if (!resolvedWsId) {
          throw new Error('Masukkan Kode Toko atau gunakan tautan undangan dari Owner.');
        }

        const safeWsId = sanitizeDocId(resolvedWsId, 'ws');
        const memberRef = doc(db, 'workspaces', safeWsId, 'members', user.uid);
        let existingMemberSnap;
        try {
          existingMemberSnap = await getDoc(memberRef);
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.GET,
            `workspaces/${safeWsId}/members/${user.uid}`,
          );
        }

        if (existingMemberSnap.exists()) {
          const mData = existingMemberSnap.data() as {isActive?: boolean};
          if (mData.isActive === false) {
            throw new Error('Akses akun Anda di toko ini sedang dinonaktifkan.');
          }
          await ensureUserDoc(user, safeWsId);
          setActiveWorkspaceId(safeWsId);
          storeRef.current.onNotify?.('Berhasil masuk ke Cloud Toko', 'success');
          return safeWsId;
        }

        // Check email-based invite first for role-accurate join
        let matchedInvite: {
          id: string;
          role: StaffRole;
          staffId: string;
        } | null = null;
        if (target.inviteId) {
          const invRef = doc(db, 'workspaces', safeWsId, 'invites', target.inviteId);
          try {
            const invSnap = await getDoc(invRef);
            if (invSnap.exists()) {
              const d = invSnap.data() as {
                active?: boolean;
                invitedEmail?: string;
                role?: StaffRole;
                staffId?: string;
              };
              if (
                d.active &&
                d.invitedEmail?.toLowerCase() === (user.email ?? '').toLowerCase()
              ) {
                matchedInvite = {
                  id: invSnap.id,
                  role: d.role ?? 'kasir',
                  staffId: d.staffId ?? '',
                };
              }
            }
          } catch {
            // Fall through to query/shareCode
          }
        }

        if (!matchedInvite && user.email) {
          try {
            const invQ = query(
              collection(db, 'workspaces', safeWsId, 'invites'),
              where('workspaceId', '==', safeWsId),
              where('invitedEmail', '==', user.email.toLowerCase()),
              limit(3),
            );
            const invDocs = await getDocs(invQ);
            const activeInv = invDocs.docs.find((d) => d.data().active === true);
            if (activeInv) {
              const d = activeInv.data() as {role?: StaffRole; staffId?: string};
              matchedInvite = {
                id: activeInv.id,
                role: d.role ?? 'kasir',
                staffId: d.staffId ?? '',
              };
            }
          } catch {
            // Continue with Share Code branch if allowed
          }
        }

        if (!matchedInvite && !cleanedCode) {
          throw new Error(
            'Email Google Anda belum diundang ke toko ini. Masukkan Kode Toko dari Owner.',
          );
        }

        const joinMemberPayload = matchedInvite
          ? {
              uid: user.uid,
              workspaceId: safeWsId,
              email: clampStr(user.email ?? '', 200),
              displayName: clampStr(user.displayName ?? user.email ?? 'Staff', 120),
              role: matchedInvite.role === 'owner' ? 'manager' : matchedInvite.role,
              staffId: clampStr(matchedInvite.staffId, 128),
              joinCode: '',
              inviteId: matchedInvite.id,
              isActive: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }
          : {
              uid: user.uid,
              workspaceId: safeWsId,
              email: clampStr(user.email ?? '', 200),
              displayName: clampStr(user.displayName ?? user.email ?? 'Kasir', 120),
              role: 'kasir' as const,
              staffId: '',
              joinCode: cleanedCode,
              inviteId: '',
              isActive: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };

        try {
          await setDoc(memberRef, joinMemberPayload);
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.CREATE,
            `workspaces/${safeWsId}/members/${user.uid}`,
          );
        }

        await ensureUserDoc(user, safeWsId);
        setActiveWorkspaceId(safeWsId);
        storeRef.current.onNotify?.(
          'Berhasil terhubung ke data toko Cloud',
          'success',
        );
        return safeWsId;
      } finally {
        setBusyAction(false);
      }
    },
    [ensureUserDoc, resetSyncTracking],
  );

  const connectWithGoogle = useCallback(
    async (inviteHint?: CloudInviteTarget | null) => {
      setBusyAction(true);
      try {
        const user = await signInWithGooglePopup();
        if (!user.emailVerified) {
          throw new Error('Akun Google harus terverifikasi untuk sinkronisasi Cloud.');
        }

        if (inviteHint?.shareCode || inviteHint?.workspaceId) {
          return await joinCloudWorkspace(inviteHint);
        }

        const userRef = doc(db, 'users', user.uid);
        let userSnap;
        try {
          userSnap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
        if (userSnap.exists()) {
          const existingWs = (userSnap.data() as {activeWorkspaceId?: string})
            .activeWorkspaceId;
          if (existingWs) {
            setActiveWorkspaceId(existingWs);
            storeRef.current.onNotify?.('Akun Cloud tersambung kembali', 'success');
            return existingWs;
          }
        }

        const ownedQ = query(
          collection(db, 'workspaces'),
          where('ownerUid', '==', user.uid),
          limit(3),
        );
        try {
          const ownedSnap = await getDocs(ownedQ);
          if (!ownedSnap.empty) {
            const wsId = ownedSnap.docs[0].id;
            await ensureUserDoc(user, wsId);
            setActiveWorkspaceId(wsId);
            storeRef.current.onNotify?.('Toko Cloud ditemukan & disinkronkan', 'success');
            return wsId;
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'workspaces');
        }

        await ensureUserDoc(user, '');
        setStatus('no-workspace');
        return '';
      } finally {
        setBusyAction(false);
      }
    },
    [ensureUserDoc, joinCloudWorkspace],
  );

  const disconnectGoogleCloud = useCallback(async () => {
    setBusyAction(true);
    try {
      resetSyncTracking();
      setWorkspaceMeta(null);
      setMembership(null);
      setActiveWorkspaceId('');
      await signOutFirebase();
      setStatus('unauthenticated');
      storeRef.current.onNotify?.(
        'Koneksi Cloud diputus. Data tetap tersimpan lokal.',
        'info',
      );
    } finally {
      setBusyAction(false);
    }
  }, [resetSyncTracking]);

  const toggleWorkspaceCodeJoin = useCallback(
    async (enabled: boolean) => {
      if (!workspaceMeta || !firebaseUser) return;
      const wsRef = doc(db, 'workspaces', workspaceMeta.id);
      const codeRef = doc(db, 'workspaceCodes', workspaceMeta.shareCode);
      const batch = writeBatch(db);
      batch.update(wsRef, {
        allowCodeJoin: enabled,
        updatedAt: serverTimestamp(),
      });
      batch.update(codeRef, {
        joinEnabled: enabled,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
        storeRef.current.onNotify?.(
          enabled
            ? 'Tautan & Kode Undangan diaktifkan'
            : 'Tautan & Kode Undangan dinonaktifkan',
          'info',
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceMeta.id}`);
      }
    },
    [firebaseUser, workspaceMeta],
  );

  // Real-time workspace & subcollections listeners
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified || !activeWorkspaceId) {
      return;
    }

    const wsId = activeWorkspaceId;
    setStatus('connecting');
    const unsubs: Array<() => void> = [];

    const markDomainHydrated = (domain: string) => {
      hydratedDomainsRef.current.add(domain);
      setRemoteHydrationCount((c) => c + 1);
      if (hydratedDomainsRef.current.size >= 8) {
        setStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      }
    };

    // 1. Workspace meta
    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', wsId),
        (snap) => {
          if (!snap.exists()) {
            setWorkspaceMeta(null);
            setActiveWorkspaceId('');
            setStatus('no-workspace');
            return;
          }
          const d = snap.data() as CloudWorkspaceMeta;
          setWorkspaceMeta({
            id: snap.id,
            name: d.name,
            ownerUid: d.ownerUid,
            ownerEmail: d.ownerEmail,
            shareCode: d.shareCode,
            allowCodeJoin: Boolean(d.allowCodeJoin),
          });
        },
        (error) => handleFirestoreError(error, OperationType.GET, `workspaces/${wsId}`),
      ),
    );

    // 2. Caller membership
    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', wsId, 'members', firebaseUser.uid),
        (snap) => {
          if (!snap.exists() || snap.data().isActive === false) {
            setMembership(null);
            setActiveWorkspaceId('');
            setStatus('no-workspace');
            storeRef.current.onNotify?.(
              'Keanggotaan Cloud Anda pada toko ini tidak aktif.',
              'error',
            );
            return;
          }
          const d = snap.data() as CloudMembershipMeta;
          setMembership(d);
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.GET,
            `workspaces/${wsId}/members/${firebaseUser.uid}`,
          ),
      ),
    );

    // 3. Merchants
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'merchants'),
          where('workspaceId', '==', wsId),
          limit(20),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const items: MerchantAccount[] = snap.docs.map((d) => {
            const data = d.data() as MerchantAccount & {workspaceId: string};
            const clean = serializeMerchantPayload(wsId, {...data, id: d.id});
            fpMap.set(d.id, JSON.stringify(clean));
            ids.add(d.id);
            return {
              id: clean.id,
              name: clean.name,
              code: clean.code,
              isActive: clean.isActive,
              disabledProductIds: clean.disabledProductIds,
              branches: clean.branches,
              createdAt:
                typeof data.createdAt === 'string'
                  ? data.createdAt
                  : new Date().toISOString(),
            };
          });
          fingerprintsRef.current.merchants = fpMap;
          knownIdsRef.current.merchants = ids;
          if (items.length > 0) {
            storeRef.current.setMerchants(items);
            if (!items.some((m) => m.id === storeRef.current.activeMerchantId)) {
              storeRef.current.setActiveMerchantId(items[0].id);
              if (items[0].branches[0]) {
                storeRef.current.setActiveBranchId(items[0].branches[0].id);
              }
            }
          }
          markDomainHydrated('merchants');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/merchants`,
          ),
      ),
    );

    // 4. Categories
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'categories'),
          where('workspaceId', '==', wsId),
          limit(200),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const items: CategoryItem[] = snap.docs.map((d) => {
            const data = d.data() as CategoryItem & {workspaceId: string};
            const clean = serializeCategoryPayload(wsId, {...data, id: d.id});
            fpMap.set(d.id, JSON.stringify(clean));
            ids.add(d.id);
            return {
              id: clean.id,
              name: clean.name,
              description: clean.description,
              createdAt:
                typeof data.createdAt === 'string'
                  ? data.createdAt
                  : new Date().toISOString(),
            };
          });
          fingerprintsRef.current.categories = fpMap;
          knownIdsRef.current.categories = ids;
          storeRef.current.setCategories(items);
          markDomainHydrated('categories');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/categories`,
          ),
      ),
    );

    // 5. Products
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'products'),
          where('workspaceId', '==', wsId),
          limit(500),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const items: ProductItem[] = snap.docs.map((d) => {
            const data = d.data() as ProductItem & {workspaceId: string};
            const clean = serializeProductPayload(wsId, {...data, id: d.id});
            fpMap.set(d.id, JSON.stringify(clean));
            ids.add(d.id);
            return {
              id: clean.id,
              name: clean.name,
              categoryId: clean.categoryId,
              price: clean.price,
              stock: clean.stock,
              unitType: clean.unitType,
              isActive: clean.isActive,
              priceHistory: clean.priceHistory,
              createdAt:
                typeof data.createdAt === 'string'
                  ? data.createdAt
                  : new Date().toISOString(),
            };
          });
          fingerprintsRef.current.products = fpMap;
          knownIdsRef.current.products = ids;
          storeRef.current.setProducts(items);
          markDomainHydrated('products');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/products`,
          ),
      ),
    );

    // 6. Transactions (bounded latest 500, sorted client-side to avoid composite index requirement)
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'transactions'),
          where('workspaceId', '==', wsId),
          limit(500),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const items: ProductTransaction[] = snap.docs
            .map((d) => {
              const data = d.data() as ProductTransaction & {
                workspaceId: string;
                createdByUid?: string;
              };
              const creatorUid = data.createdByUid || firebaseUser.uid;
              txCreatorsRef.current.set(d.id, creatorUid);
              const clean = serializeTransactionPayload(
                wsId,
                {...data, id: d.id},
                creatorUid,
              );
              fpMap.set(d.id, JSON.stringify(clean));
              ids.add(d.id);
              return {
                id: clean.id,
                productId: clean.productId,
                type: clean.type,
                qty: clean.qty,
                date: clean.date,
                note: clean.note,
                refCode: clean.refCode,
                ...(clean.originalRefCode
                  ? {originalRefCode: clean.originalRefCode}
                  : {}),
                ...(clean.previousType === 'masuk' ||
                clean.previousType === 'keluar'
                  ? {previousType: clean.previousType}
                  : {}),
                ...(clean.originalNote
                  ? {originalNote: clean.originalNote}
                  : {}),
              };
            })
            .sort(
              (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
            );
          fingerprintsRef.current.transactions = fpMap;
          knownIdsRef.current.transactions = ids;
          storeRef.current.setTransactions(items);
          markDomainHydrated('transactions');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/transactions`,
          ),
      ),
    );

    // 7. PayLater orders
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'payLaterOrders'),
          where('workspaceId', '==', wsId),
          limit(100),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const items: PayLaterOrder[] = snap.docs.map((d) => {
            const data = d.data() as PayLaterOrder & {
              workspaceId: string;
              createdAtIso?: string;
            };
            const clean = serializePayLaterPayload(wsId, {
              ...data,
              id: d.id,
              createdAt:
                typeof data.createdAtIso === 'string'
                  ? data.createdAtIso
                  : new Date().toISOString(),
            });
            fpMap.set(d.id, JSON.stringify(clean));
            ids.add(d.id);
            return {
              id: clean.id,
              customerName: clean.customerName,
              items: clean.items,
              refCode: clean.refCode,
              createdAt: clean.createdAtIso,
            };
          });
          fingerprintsRef.current.payLaterOrders = fpMap;
          knownIdsRef.current.payLaterOrders = ids;
          storeRef.current.setPayLaterOrders(items);
          markDomainHydrated('payLaterOrders');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/payLaterOrders`,
          ),
      ),
    );

    // 8. Promotions
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'promotions'),
          where('workspaceId', '==', wsId),
          limit(100),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const items: ProductPromotion[] = snap.docs.map((d) => {
            const data = d.data() as ProductPromotion & {workspaceId: string};
            const clean = serializePromotionPayload(wsId, {...data, id: d.id});
            fpMap.set(d.id, JSON.stringify(clean));
            ids.add(d.id);
            return {
              ...clean,
              createdAt:
                typeof data.createdAt === 'string'
                  ? data.createdAt
                  : new Date().toISOString(),
            };
          });
          fingerprintsRef.current.promotions = fpMap;
          knownIdsRef.current.promotions = ids;
          storeRef.current.setPromotions(items);
          markDomainHydrated('promotions');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/promotions`,
          ),
      ),
    );

    // 9. Recipes
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'recipes'),
          where('workspaceId', '==', wsId),
          limit(200),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const items: ProductRecipe[] = snap.docs.map((d) => {
            const data = d.data() as ProductRecipe & {workspaceId: string};
            const clean = serializeRecipePayload(wsId, {...data, id: d.id});
            fpMap.set(d.id, JSON.stringify(clean));
            ids.add(d.id);
            return {
              ...clean,
              createdAt:
                typeof data.createdAt === 'string'
                  ? data.createdAt
                  : new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
          });
          fingerprintsRef.current.recipes = fpMap;
          knownIdsRef.current.recipes = ids;
          storeRef.current.setRecipes(items);
          markDomainHydrated('recipes');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/recipes`,
          ),
      ),
    );

    // 10. Staff roster (non-PII)
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'staff'),
          where('workspaceId', '==', wsId),
          limit(100),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const prevLocalMap = new Map(
            storeRef.current.staffList.map((m) => [m.id, m]),
          );
          const items: StaffMember[] = snap.docs.map((d) => {
            const data = d.data() as {
              name: string;
              role: StaffRole;
              merchantId: string;
              assignedBranchId: string;
              isActive: boolean;
              hasPassword: boolean;
              passwordHash: string;
              passwordSalt: string;
              hasPin: boolean;
              pinHash: string;
            };
            const rosterObj = {
              id: d.id,
              workspaceId: wsId,
              name: data.name,
              role: data.role,
              merchantId: data.merchantId ?? '',
              assignedBranchId: data.assignedBranchId ?? '',
              isActive: data.isActive !== false,
              hasPassword: Boolean(data.hasPassword),
              passwordHash: data.passwordHash ?? '',
              passwordSalt: data.passwordSalt ?? '',
              hasPin: Boolean(data.hasPin),
              pinHash: data.pinHash ?? '',
            };
            fpMap.set(d.id, JSON.stringify(rosterObj));
            ids.add(d.id);
            const existingLocal = prevLocalMap.get(d.id);
            return {
              id: d.id,
              name: data.name,
              role: data.role,
              merchantId: data.merchantId ?? '',
              assignedBranchId: data.assignedBranchId ?? '',
              isActive: data.isActive !== false,
              hasPassword: Boolean(data.hasPassword),
              passwordHash: data.passwordHash ?? '',
              passwordSalt: data.passwordSalt ?? '',
              hasPin: Boolean(data.hasPin),
              pinHash: data.pinHash ?? '',
              phone: existingLocal?.phone ?? '',
              email: existingLocal?.email ?? '',
              pin: existingLocal?.pin ?? '',
              password: existingLocal?.password ?? '',
              avatarDataUrl: existingLocal?.avatarDataUrl ?? '',
              createdAt:
                existingLocal?.createdAt ?? new Date().toISOString(),
            };
          });
          fingerprintsRef.current.staff = fpMap;
          knownIdsRef.current.staff = ids;
          if (items.length > 0) {
            storeRef.current.setStaffList(items);
          }
          markDomainHydrated('staff');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/staff`,
          ),
      ),
    );

    // 11. Config docs
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'config'),
          where('workspaceId', '==', wsId),
          limit(10),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          snap.docs.forEach((d) => {
            const raw = d.data() as {payload?: Record<string, unknown>};
            const docPayload = {
              id: d.id,
              workspaceId: wsId,
              payload: raw.payload ?? {},
            };
            fpMap.set(d.id, JSON.stringify(docPayload));
            ids.add(d.id);
            if (d.id === 'pdfSettings' && raw.payload) {
              storeRef.current.setPdfSettings((prev) => ({
                ...DEFAULT_PDF_SETTINGS,
                ...prev,
                ...(raw.payload as Partial<PdfExportSettings>),
              }));
            } else if (d.id === 'receiptSettings' && raw.payload) {
              storeRef.current.setReceiptSettings((prev) => ({
                ...DEFAULT_RECEIPT_SETTINGS,
                ...prev,
                ...(raw.payload as Partial<ReceiptSettings>),
              }));
            } else if (d.id === 'rolePermissions' && raw.payload) {
              storeRef.current.setRolePermissions({
                ...DEFAULT_ROLE_PERMISSIONS,
                ...(raw.payload as Partial<RolePermissionsMap>),
              });
            } else if (
              d.id === 'homeProductOrder' &&
              raw.payload &&
              Array.isArray((raw.payload as {order?: unknown}).order)
            ) {
              storeRef.current.setHomeProductOrder(
                (raw.payload as {order: string[]}).order,
              );
            }
          });
          fingerprintsRef.current.config = fpMap;
          knownIdsRef.current.config = ids;
          markDomainHydrated('config');
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/config`,
          ),
      ),
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, activeWorkspaceId]);

  // Staff PII listener (scoped strictly to role: owner/manager lists all; others get only self)
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeWorkspaceId || !membership?.isActive) {
      return;
    }
    const wsId = activeWorkspaceId;
    const isAdminOrOwner =
      membership.role === 'owner' || membership.role === 'manager';

    if (isAdminOrOwner) {
      return onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'staffPrivate'),
          where('workspaceId', '==', wsId),
          limit(100),
        ),
        (snap) => {
          const fpMap = new Map<string, string>();
          const ids = new Set<string>();
          const privById = new Map<string, {phone: string; email: string}>();
          snap.docs.forEach((d) => {
            const data = d.data() as {
              staffId?: string;
              phone?: string;
              email?: string;
            };
            const privPayload = {
              id: d.id,
              workspaceId: wsId,
              staffId: data.staffId || d.id,
              phone: data.phone ?? '',
              email: data.email ?? '',
            };
            fpMap.set(d.id, JSON.stringify(privPayload));
            ids.add(d.id);
            privById.set(d.id, {
              phone: privPayload.phone,
              email: privPayload.email,
            });
          });
          fingerprintsRef.current.staffPrivate = fpMap;
          knownIdsRef.current.staffPrivate = ids;
          storeRef.current.setStaffList((prev) =>
            prev.map((m) => {
              const p = privById.get(m.id);
              return p ? {...m, phone: p.phone, email: p.email} : m;
            }),
          );
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `workspaces/${wsId}/staffPrivate`,
          ),
      );
    }

    if (!membership.staffId) return;
    const targetStaffId = sanitizeDocId(membership.staffId, 'staff');
    return onSnapshot(
      doc(db, 'workspaces', wsId, 'staffPrivate', targetStaffId),
      (d) => {
        if (!d.exists()) return;
        const data = d.data() as {phone?: string; email?: string};
        const privPayload = {
          id: d.id,
          workspaceId: wsId,
          staffId: d.id,
          phone: data.phone ?? '',
          email: data.email ?? '',
        };
        fingerprintsRef.current.staffPrivate.set(
          d.id,
          JSON.stringify(privPayload),
        );
        knownIdsRef.current.staffPrivate.add(d.id);
        storeRef.current.setStaffList((prev) =>
          prev.map((m) =>
            m.id === d.id
              ? {...m, phone: privPayload.phone, email: privPayload.email}
              : m,
          ),
        );
      },
      (error) =>
        handleFirestoreError(
          error,
          OperationType.GET,
          `workspaces/${wsId}/staffPrivate/${targetStaffId}`,
        ),
    );
  }, [authReady, firebaseUser, activeWorkspaceId, membership?.isActive, membership?.role, membership?.staffId]);

  // Debounced outbound diff sync (only after initial workspace hydration, zero no-op writes)
  const syncTimerRef = useRef<number | null>(null);
  const {
    categories,
    products,
    transactions,
    payLaterOrders,
    homeProductOrder,
    pdfSettings,
    staffList,
    merchants,
    rolePermissions,
    promotions,
    recipes,
    receiptSettings,
  } = store;

  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !activeWorkspaceId ||
      !membership?.isActive ||
      hydratedDomainsRef.current.size < 8
    ) {
      return;
    }

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }

    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void (async () => {
        const wsId = activeWorkspaceId;
        const uid = firebaseUser.uid;
        const memberRole = membership.role;
        const canEditCatalog =
          memberRole === 'owner' ||
          memberRole === 'manager' ||
          memberRole === 'admin';
        const canEditMerchantsAndStaff =
          memberRole === 'owner' || memberRole === 'manager';

        const ops: Array<(batch: WriteBatch) => void> = [];
        const fp = fingerprintsRef.current;
        const known = knownIdsRef.current;

        const syncCollectionDiff = <T extends Record<string, unknown>>(
          domain: string,
          subPath: string,
          nextItems: Array<{id: string; payload: T}>,
          updateAllowedKeys: ReadonlyArray<keyof T>,
          allowCreate: boolean,
          allowUpdate: boolean,
          allowDelete: boolean,
        ) => {
          const prevFp = fp[domain];
          const prevIds = known[domain];
          const nextIdSet = new Set<string>();

          for (const {id, payload} of nextItems) {
            nextIdSet.add(id);
            const serialized = JSON.stringify(payload);
            const oldSerialized = prevFp.get(id);
            if (oldSerialized === serialized) continue;

            if (!prevIds.has(id)) {
              if (!allowCreate) continue;
              prevFp.set(id, serialized);
              prevIds.add(id);
              ops.push((batch) => {
                batch.set(doc(db, 'workspaces', wsId, subPath, id), {
                  ...payload,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });
            } else if (allowUpdate) {
              prevFp.set(id, serialized);
              ops.push((batch) => {
                batch.update(
                  doc(db, 'workspaces', wsId, subPath, id),
                  buildUpdateFields(payload, updateAllowedKeys),
                );
              });
            }
          }

          if (allowDelete) {
            for (const oldId of Array.from(prevIds)) {
              if (!nextIdSet.has(oldId)) {
                prevFp.delete(oldId);
                prevIds.delete(oldId);
                ops.push((batch) => {
                  batch.delete(doc(db, 'workspaces', wsId, subPath, oldId));
                });
              }
            }
          }
        };

        if (canEditMerchantsAndStaff) {
          syncCollectionDiff(
            'merchants',
            'merchants',
            merchants.slice(0, 20).map((m) => {
              const payload = serializeMerchantPayload(wsId, m);
              return {id: payload.id, payload};
            }),
            ['name', 'code', 'isActive', 'disabledProductIds', 'branches'],
            memberRole === 'owner',
            true,
            memberRole === 'owner',
          );
        }

        if (canEditCatalog) {
          syncCollectionDiff(
            'categories',
            'categories',
            categories.slice(0, 200).map((c) => {
              const payload = serializeCategoryPayload(wsId, c);
              return {id: payload.id, payload};
            }),
            ['name', 'description'],
            true,
            true,
            true,
          );
        }

        // Products: Owner/Manager/Admin update full catalog; Kasir updates only stock
        syncCollectionDiff(
          'products',
          'products',
          products.slice(0, 500).map((p) => {
            const payload = serializeProductPayload(wsId, p);
            return {id: payload.id, payload};
          }),
          canEditCatalog
            ? [
                'name',
                'categoryId',
                'price',
                'stock',
                'unitType',
                'isActive',
                'priceHistory',
              ]
            : ['stock'],
          canEditCatalog,
          true,
          canEditCatalog,
        );

        // Transactions: any active member creates/updates; deletes handled explicitly via deleteCloudDoc
        const txItems = transactions.slice(0, 500).map((t) => {
          const id = sanitizeDocId(t.id, 'trx');
          const creator = txCreatorsRef.current.get(id) ?? uid;
          txCreatorsRef.current.set(id, creator);
          const payload = serializeTransactionPayload(wsId, t, creator);
          return {id: payload.id, payload};
        });
        syncCollectionDiff(
          'transactions',
          'transactions',
          txItems,
          ['type', 'refCode', 'note', 'originalRefCode', 'previousType', 'originalNote'],
          true,
          true,
          false,
        );

        syncCollectionDiff(
          'payLaterOrders',
          'payLaterOrders',
          payLaterOrders.slice(0, 100).map((o) => {
            const payload = serializePayLaterPayload(wsId, o);
            return {id: payload.id, payload};
          }),
          ['customerName', 'items', 'refCode', 'createdAtIso'],
          true,
          true,
          true,
        );

        if (canEditCatalog) {
          syncCollectionDiff(
            'promotions',
            'promotions',
            promotions.slice(0, 100).map((p) => {
              const payload = serializePromotionPayload(wsId, p);
              return {id: payload.id, payload};
            }),
            [
              'name',
              'scheduleMode',
              'eventPresetId',
              'eventName',
              'startDate',
              'endDate',
              'startTime',
              'endTime',
              'discountType',
              'discountValue',
              'targetType',
              'targetProductIds',
              'targetCategoryIds',
              'merchantId',
              'branchId',
              'isActive',
            ],
            true,
            true,
            true,
          );

          syncCollectionDiff(
            'recipes',
            'recipes',
            recipes.slice(0, 200).map((r) => {
              const payload = serializeRecipePayload(wsId, r);
              return {id: payload.id, payload};
            }),
            [
              'targetProductId',
              'name',
              'yieldQty',
              'ingredients',
              'notes',
              'autoDeductStock',
              'isActive',
            ],
            true,
            true,
            true,
          );
        }

        if (canEditMerchantsAndStaff) {
          const staffSerialized = await Promise.all(
            staffList.slice(0, 100).map((m) => serializeStaffPayloads(wsId, m)),
          );
          syncCollectionDiff(
            'staff',
            'staff',
            staffSerialized.map((s) => ({id: s.roster.id, payload: s.roster})),
            [
              'name',
              'role',
              'merchantId',
              'assignedBranchId',
              'isActive',
              'hasPassword',
              'passwordHash',
              'passwordSalt',
              'hasPin',
              'pinHash',
            ],
            true,
            true,
            memberRole === 'owner',
          );
          syncCollectionDiff(
            'staffPrivate',
            'staffPrivate',
            staffSerialized.map((s) => ({id: s.priv.id, payload: s.priv})),
            ['phone', 'email'],
            memberRole === 'owner',
            true,
            memberRole === 'owner',
          );
        }

        if (canEditCatalog) {
          const configCandidates: Array<{
            id: string;
            payload: Record<string, unknown>;
          }> = [
            {
              id: 'pdfSettings',
              payload: sanitizePdfSettingsForCloud(
                pdfSettings,
              ) as unknown as Record<string, unknown>,
            },
            {
              id: 'receiptSettings',
              payload: stripUndefinedDeep(
                receiptSettings,
              ) as unknown as Record<string, unknown>,
            },
            {
              id: 'homeProductOrder',
              payload: {order: homeProductOrder.slice(0, 500)},
            },
          ];
          if (memberRole === 'owner') {
            configCandidates.push({
              id: 'rolePermissions',
              payload: stripUndefinedDeep(
                rolePermissions,
              ) as unknown as Record<string, unknown>,
            });
          }

          for (const cfg of configCandidates) {
            const docObj = {
              id: cfg.id,
              workspaceId: wsId,
              payload: cfg.payload,
            };
            const serialized = JSON.stringify(docObj);
            if (fp.config.get(cfg.id) === serialized) continue;

            if (!known.config.has(cfg.id)) {
              fp.config.set(cfg.id, serialized);
              known.config.add(cfg.id);
              ops.push((batch) => {
                batch.set(doc(db, 'workspaces', wsId, 'config', cfg.id), {
                  ...docObj,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });
            } else {
              fp.config.set(cfg.id, serialized);
              ops.push((batch) => {
                batch.update(doc(db, 'workspaces', wsId, 'config', cfg.id), {
                  payload: docObj.payload,
                  updatedAt: serverTimestamp(),
                });
              });
            }
          }
        }

        if (ops.length === 0) return;
        setStatus('syncing');
        await commitBatchedOps(ops, `workspaces/${wsId}`);
        setStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      })();
    }, 650);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [
    authReady,
    firebaseUser,
    activeWorkspaceId,
    membership?.isActive,
    membership?.role,
    remoteHydrationCount,
    categories,
    products,
    transactions,
    payLaterOrders,
    homeProductOrder,
    pdfSettings,
    staffList,
    merchants,
    rolePermissions,
    promotions,
    recipes,
    receiptSettings,
  ]);

  // Helper for deleting a single transaction doc cleanly when needed
  const deleteCloudDoc = useCallback(
    async (subPath: string, docId: string) => {
      if (!activeWorkspaceId || !firebaseUser) return;
      try {
        await deleteDoc(
          doc(db, 'workspaces', activeWorkspaceId, subPath, sanitizeDocId(docId)),
        );
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `workspaces/${activeWorkspaceId}/${subPath}/${docId}`,
        );
      }
    },
    [activeWorkspaceId, firebaseUser],
  );

  // Sync invite documents when owner/manager adds/edits staff emails
  const syncStaffEmailInvite = useCallback(
    async (member: StaffMember) => {
      if (
        !activeWorkspaceId ||
        !firebaseUser ||
        !membership ||
        (membership.role !== 'owner' && membership.role !== 'manager')
      ) {
        return;
      }
      const staffId = sanitizeDocId(member.id, 'staff');
      const cleanedEmail = member.email.trim().toLowerCase();
      const invRef = doc(db, 'workspaces', activeWorkspaceId, 'invites', staffId);

      if (!cleanedEmail || !cleanedEmail.includes('@') || member.role === 'owner') {
        try {
          const existingSnap = await getDoc(invRef);
          if (existingSnap.exists()) {
            await deleteDoc(invRef);
          }
        } catch {
          // Ignore missing invite delete
        }
        return;
      }

      try {
        const existingSnap = await getDoc(invRef);
        if (!existingSnap.exists()) {
          await setDoc(invRef, {
            id: staffId,
            workspaceId: activeWorkspaceId,
            invitedEmail: clampStr(cleanedEmail, 200),
            role: member.role,
            staffId,
            active: member.isActive !== false,
            createdByUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(invRef, {
            invitedEmail: clampStr(cleanedEmail, 200),
            role: member.role,
            staffId,
            active: member.isActive !== false,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `workspaces/${activeWorkspaceId}/invites/${staffId}`,
        );
      }
    },
    [activeWorkspaceId, firebaseUser, membership],
  );

  const shareUrl = useMemo(() => {
    if (!workspaceMeta?.shareCode) return '';
    return buildWorkspaceShareUrl(workspaceMeta.shareCode, workspaceMeta.id);
  }, [workspaceMeta]);

  return {
    authReady,
    firebaseUser,
    activeWorkspaceId,
    workspaceMeta,
    membership,
    status,
    lastSyncedAt,
    busyAction,
    shareUrl,
    connectWithGoogle,
    createCloudWorkspace,
    joinCloudWorkspace,
    disconnectGoogleCloud,
    toggleWorkspaceCodeJoin,
    deleteCloudDoc,
    syncStaffEmailInvite,
  };
}
