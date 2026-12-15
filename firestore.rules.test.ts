import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, serverTimestamp, writeBatch } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

export async function setupRulesTestEnv() {
  testEnv = await initializeTestEnvironment({
    projectId: 'epos-security-test',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  return testEnv;
}

export async function runDirtyDozenSecurityChecks() {
  const env = await setupRulesTestEnv();
  try {
    const ownerCtx = env.authenticatedContext('owner-1', {
      email: 'owner@example.com',
      email_verified: true,
    });
    const kasirCtx = env.authenticatedContext('kasir-1', {
      email: 'kasir@example.com',
      email_verified: true,
    });
    const unverifiedCtx = env.authenticatedContext('spoof-1', {
      email: 'staff@example.com',
      email_verified: false,
    });
    const outsiderCtx = env.authenticatedContext('outsider-1', {
      email: 'outsider@example.com',
      email_verified: true,
    });

    const ownerDb = ownerCtx.firestore();
    const kasirDb = kasirCtx.firestore();
    const unverifiedDb = unverifiedCtx.firestore();
    const outsiderDb = outsiderCtx.firestore();

    // Seed legitimate workspace + owner member + product + invite + staffPrivate
    const batch = writeBatch(ownerDb);
    batch.set(doc(ownerDb, 'workspaces', 'ws-1'), {
      id: 'ws-1',
      name: 'Toko Utama',
      ownerUid: 'owner-1',
      ownerEmail: 'owner@example.com',
      shareCode: 'EPOS-998877',
      allowCodeJoin: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(ownerDb, 'workspaces', 'ws-1', 'members', 'owner-1'), {
      uid: 'owner-1',
      workspaceId: 'ws-1',
      email: 'owner@example.com',
      displayName: 'Owner',
      role: 'owner',
      staffId: 'staff-owner',
      joinCode: '',
      inviteId: '',
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(ownerDb, 'workspaceCodes', 'EPOS-998877'), {
      shareCode: 'EPOS-998877',
      workspaceId: 'ws-1',
      ownerUid: 'owner-1',
      storeName: 'Toko Utama',
      joinEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(batch.commit());

    await assertSucceeds(
      setDoc(doc(ownerDb, 'workspaces', 'ws-1', 'members', 'kasir-1'), {
        uid: 'kasir-1',
        workspaceId: 'ws-1',
        email: 'kasir@example.com',
        displayName: 'Kasir 1',
        role: 'kasir',
        staffId: 'staff-kasir-1',
        joinCode: '',
        inviteId: '',
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 1. Shadow field injection on product create
    await assertFails(
      setDoc(doc(ownerDb, 'workspaces', 'ws-1', 'products', 'prod-1'), {
        id: 'prod-1',
        workspaceId: 'ws-1',
        name: 'Air Mineral',
        categoryId: 'cat-1',
        price: 5000,
        stock: 10,
        unitType: 'pcs',
        isActive: true,
        priceHistory: [],
        ghostAdminField: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 2. Privilege escalation on self-join via share code
    await assertFails(
      setDoc(doc(outsiderDb, 'workspaces', 'ws-1', 'members', 'outsider-1'), {
        uid: 'outsider-1',
        workspaceId: 'ws-1',
        email: 'outsider@example.com',
        displayName: 'Attacker',
        role: 'owner',
        staffId: '',
        joinCode: 'EPOS-998877',
        inviteId: '',
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 3. Email spoof attack (email_verified: false)
    await assertFails(
      setDoc(doc(unverifiedDb, 'users', 'spoof-1'), {
        uid: 'spoof-1',
        email: 'staff@example.com',
        displayName: 'Spoofer',
        activeWorkspaceId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 4. PII scraping on /users
    await assertFails(getDoc(doc(outsiderDb, 'users', 'owner-1')));

    // 5. PII scraping on staffPrivate by non-matching kasir
    await assertSucceeds(
      setDoc(doc(ownerDb, 'workspaces', 'ws-1', 'staffPrivate', 'staff-other'), {
        id: 'staff-other',
        workspaceId: 'ws-1',
        staffId: 'staff-other',
        phone: '08123456789',
        email: 'secret@example.com',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(getDoc(doc(kasirDb, 'workspaces', 'ws-1', 'staffPrivate', 'staff-other')));

    // 6. ID poisoning (oversized 200-char ID)
    await assertFails(
      setDoc(doc(ownerDb, 'workspaces', 'ws-1', 'categories', 'a'.repeat(200)), {
        id: 'a'.repeat(200),
        workspaceId: 'ws-1',
        name: 'Bad',
        description: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 7. Client timestamp forgery
    await assertFails(
      setDoc(doc(ownerDb, 'workspaces', 'ws-1', 'categories', 'cat-1'), {
        id: 'cat-1',
        workspaceId: 'ws-1',
        name: 'Minuman',
        description: '',
        createdAt: '2020-01-01T00:00:00Z',
        updatedAt: serverTimestamp(),
      }),
    );

    // Seed valid product
    await assertSucceeds(
      setDoc(doc(ownerDb, 'workspaces', 'ws-1', 'products', 'prod-1'), {
        id: 'prod-1',
        workspaceId: 'ws-1',
        name: 'Air Mineral',
        categoryId: 'cat-1',
        price: 5000,
        stock: 10,
        unitType: 'pcs',
        isActive: true,
        priceHistory: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 8. Immutable field mutation (createdAt modified)
    await assertFails(
      updateDoc(doc(ownerDb, 'workspaces', 'ws-1', 'products', 'prod-1'), {
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 9. Tier-2 Kasir trying to modify product price
    await assertFails(
      updateDoc(doc(kasirDb, 'workspaces', 'ws-1', 'products', 'prod-1'), {
        price: 1,
        updatedAt: serverTimestamp(),
      }),
    );

    // 10. Non-owner trying to tamper with rolePermissions
    await assertFails(
      setDoc(doc(kasirDb, 'workspaces', 'ws-1', 'config', 'rolePermissions'), {
        id: 'rolePermissions',
        workspaceId: 'ws-1',
        payload: {},
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 11. Unscoped list query by outsider on /workspaces
    await assertFails(getDocs(collection(outsiderDb, 'workspaces')));

    // 12. Orphaned workspace create without atomic owner member doc
    await assertFails(
      setDoc(doc(outsiderDb, 'workspaces', 'ws-orphan'), {
        id: 'ws-orphan',
        name: 'Orphan',
        ownerUid: 'outsider-1',
        ownerEmail: 'outsider@example.com',
        shareCode: 'EPOS-ORPHAN1',
        allowCodeJoin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } finally {
    await env.cleanup();
  }
}
