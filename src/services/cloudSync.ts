import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AssistantSettings,
  CrmContact,
  ExpenseRecord,
  InvoiceRecord,
  JarvisAutomation,
  LearnedHabit,
  LocalWorkspaceState,
  MeetingNoteRecord,
  PersonalMemoryItem,
  ReminderTask,
  SupplierBlankItem,
  VaultNote,
  WhatsAppOrder,
} from '../types';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const firebaseAuth = getAuth(app);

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
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity test (required by Firebase integration guidelines)
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export type CloudVaultKind =
  | 'order'
  | 'reminder'
  | 'contact'
  | 'invoice'
  | 'expense'
  | 'memory'
  | 'note'
  | 'supplier'
  | 'meeting'
  | 'habit'
  | 'automation';

function sanitizeId(raw: string): string {
  const cleaned = (raw || 'item').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 110);
  return cleaned || `item_${Date.now().toString(36)}`;
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

// Recursively strip undefined values & large base64 data URLs so Firestore docs stay compact (<10KB)
function sanitizeForFirestore(value: unknown, depth = 0): unknown {
  if (depth > 6) return null;
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value as number) || typeof value === 'boolean' ? value : 0;
  }
  if (typeof value === 'string') {
    if (value.startsWith('data:image/') || value.startsWith('data:audio/')) {
      return '';
    }
    return value.slice(0, 6000);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 60).map((item) => sanitizeForFirestore(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

async function ensureMasterUserDoc(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = clampString(user.displayName || user.email || 'MOE Principal', 160);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function pushSettingsToCloud(user: User, settings: AssistantSettings): Promise<void> {
  if (!user.emailVerified) return;
  await ensureMasterUserDoc(user);
  const path = `users/${user.uid}/profile/settings`;
  const ref = doc(db, 'users', user.uid, 'profile', 'settings');
  const fields = {
    ownerName: clampString(settings.ownerName, 120),
    honorific: clampString(settings.honorific || 'sir', 40),
    businessName: clampString(settings.businessName, 160),
    alertWhatsAppNumber: clampString(settings.alertWhatsAppNumber, 40),
    currency: clampString(settings.currency || 'ZAR', 10),
    vatEnabled: Boolean(settings.vatEnabled),
    vatRate: Math.min(50, Math.max(0, Number(settings.vatRate ?? 15) || 15)),
    vatNumber: clampString(settings.vatNumber, 64),
    bankName: clampString(settings.bankName, 120),
    bankAccountHolder: clampString(settings.bankAccountHolder, 160),
    bankAccountNumber: clampString(settings.bankAccountNumber, 64),
    bankBranchCode: clampString(settings.bankBranchCode, 32),
    bankAccountType: clampString(settings.bankAccountType, 64),
    bankPaymentReferenceHint: clampString(settings.bankPaymentReferenceHint, 120),
    liveVoiceId: clampString(settings.liveVoiceId || 'Charon', 80),
    speakingRate: Math.min(2.0, Math.max(0.5, Number(settings.speakingRate) || 1.0)),
    routingProfile: (['balanced', 'deep_reasoning', 'fast_low_latency'].includes(settings.routingProfile)
      ? settings.routingProfile
      : 'balanced') as AssistantSettings['routingProfile'],
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

interface SyncedItemDescriptor {
  docId: string;
  kind: CloudVaultKind;
  title: string;
  status: string;
  payload: Record<string, unknown>;
}

function collectSyncItems(state: LocalWorkspaceState): SyncedItemDescriptor[] {
  const items: SyncedItemDescriptor[] = [];

  for (const o of state.orders.slice(0, 40)) {
    items.push({
      docId: sanitizeId(`order_${o.id}`),
      kind: 'order',
      title: clampString(o.customerName || 'Order', 240),
      status: clampString(o.apparelSpecs?.productionStage || o.status || 'new', 64),
      payload: sanitizeForFirestore(o) as Record<string, unknown>,
    });
  }
  for (const r of state.reminders.slice(0, 40)) {
    items.push({
      docId: sanitizeId(`reminder_${r.id}`),
      kind: 'reminder',
      title: clampString(r.title, 240),
      status: r.completed ? 'completed' : 'open',
      payload: sanitizeForFirestore(r) as Record<string, unknown>,
    });
  }
  for (const c of state.contacts.slice(0, 40)) {
    items.push({
      docId: sanitizeId(`contact_${c.id}`),
      kind: 'contact',
      title: clampString(c.name, 240),
      status: clampString(c.stage || 'lead', 64),
      payload: sanitizeForFirestore(c) as Record<string, unknown>,
    });
  }
  for (const inv of state.invoices.slice(0, 30)) {
    items.push({
      docId: sanitizeId(`invoice_${inv.id}`),
      kind: 'invoice',
      title: clampString(`${inv.invoiceNumber} — ${inv.clientName}`, 240),
      status: clampString(inv.status || 'draft', 64),
      payload: sanitizeForFirestore(inv) as Record<string, unknown>,
    });
  }
  for (const exp of state.expenses.slice(0, 30)) {
    items.push({
      docId: sanitizeId(`expense_${exp.id}`),
      kind: 'expense',
      title: clampString(exp.vendor, 240),
      status: clampString(exp.category || 'general', 64),
      payload: sanitizeForFirestore(exp) as Record<string, unknown>,
    });
  }
  for (const mem of state.memories.slice(0, 40)) {
    items.push({
      docId: sanitizeId(`memory_${mem.id}`),
      kind: 'memory',
      title: clampString(mem.fact, 240),
      status: clampString(mem.category || 'personal', 64),
      payload: sanitizeForFirestore(mem) as Record<string, unknown>,
    });
  }
  for (const n of state.notes.slice(0, 25)) {
    items.push({
      docId: sanitizeId(`note_${n.id}`),
      kind: 'note',
      title: clampString(n.title, 240),
      status: clampString(n.folder || 'SOP', 64),
      payload: sanitizeForFirestore(n) as Record<string, unknown>,
    });
  }
  for (const s of state.suppliers.slice(0, 25)) {
    items.push({
      docId: sanitizeId(`supplier_${s.id}`),
      kind: 'supplier',
      title: clampString(`${s.supplierName} — ${s.garmentName}`, 240),
      status: 'active',
      payload: sanitizeForFirestore(s) as Record<string, unknown>,
    });
  }
  for (const m of (state.meetings || []).slice(0, 25)) {
    items.push({
      docId: sanitizeId(`meeting_${m.id}`),
      kind: 'meeting',
      title: clampString(m.title, 240),
      status: m.appliedToVault ? 'applied' : 'recorded',
      payload: sanitizeForFirestore(m) as Record<string, unknown>,
    });
  }
  for (const h of state.habits.slice(0, 20)) {
    items.push({
      docId: sanitizeId(`habit_${h.id}`),
      kind: 'habit',
      title: clampString(h.rule, 240),
      status: h.active ? 'active' : 'paused',
      payload: sanitizeForFirestore(h) as Record<string, unknown>,
    });
  }
  for (const a of state.automations.slice(0, 20)) {
    items.push({
      docId: sanitizeId(`automation_${a.id}`),
      kind: 'automation',
      title: clampString(a.name, 240),
      status: clampString(a.status || 'active', 64),
      payload: sanitizeForFirestore(a) as Record<string, unknown>,
    });
  }

  return items;
}

// Track last-synced payload hashes so we skip no-op writes and preserve free-tier Firestore quota
const syncedHashCache = new Map<string, string>();
let lastSettingsHash = '';

export async function pushWorkspaceDiffToCloud(
  user: User,
  state: LocalWorkspaceState,
  forceAll = false
): Promise<number> {
  if (!user.emailVerified) return 0;
  let writes = 0;

  const settingsHash = JSON.stringify({
    ownerName: state.settings.ownerName,
    honorific: state.settings.honorific,
    businessName: state.settings.businessName,
    alertWhatsAppNumber: state.settings.alertWhatsAppNumber,
    currency: state.settings.currency,
    vatEnabled: state.settings.vatEnabled,
    vatRate: state.settings.vatRate,
    vatNumber: state.settings.vatNumber,
    bankName: state.settings.bankName,
    bankAccountHolder: state.settings.bankAccountHolder,
    bankAccountNumber: state.settings.bankAccountNumber,
    bankBranchCode: state.settings.bankBranchCode,
    bankAccountType: state.settings.bankAccountType,
    bankPaymentReferenceHint: state.settings.bankPaymentReferenceHint,
    liveVoiceId: state.settings.liveVoiceId,
    speakingRate: state.settings.speakingRate,
    routingProfile: state.settings.routingProfile,
  });

  if (forceAll || settingsHash !== lastSettingsHash) {
    await pushSettingsToCloud(user, state.settings);
    lastSettingsHash = settingsHash;
    writes++;
  } else {
    await ensureMasterUserDoc(user);
  }

  const desired = collectSyncItems(state);
  const desiredIds = new Set(desired.map((d) => d.docId));

  // Upsert changed items only (quota-efficient)
  for (const item of desired) {
    const hash = JSON.stringify([item.kind, item.title, item.status, item.payload]);
    if (!forceAll && syncedHashCache.get(item.docId) === hash) continue;

    const path = `users/${user.uid}/vaultItems/${item.docId}`;
    const ref = doc(db, 'users', user.uid, 'vaultItems', item.docId);
    try {
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        await setDoc(ref, {
          ownerId: user.uid,
          kind: item.kind,
          title: item.title,
          status: item.status,
          payload: item.payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          kind: item.kind,
          title: item.title,
          status: item.status,
          payload: item.payload,
          updatedAt: serverTimestamp(),
        });
      }
      syncedHashCache.set(item.docId, hash);
      writes++;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  // Delete cloud items removed locally (only for IDs known to this session)
  for (const prevDocId of Array.from(syncedHashCache.keys())) {
    if (!desiredIds.has(prevDocId)) {
      const path = `users/${user.uid}/vaultItems/${prevDocId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'vaultItems', prevDocId));
        syncedHashCache.delete(prevDocId);
        writes++;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    }
  }

  return writes;
}

export interface CloudMergePatch {
  settingsPatch?: Partial<AssistantSettings>;
  orders?: WhatsAppOrder[];
  reminders?: ReminderTask[];
  contacts?: CrmContact[];
  invoices?: InvoiceRecord[];
  expenses?: ExpenseRecord[];
  memories?: PersonalMemoryItem[];
  notes?: VaultNote[];
  suppliers?: SupplierBlankItem[];
  meetings?: MeetingNoteRecord[];
  habits?: LearnedHabit[];
  automations?: JarvisAutomation[];
}

export function subscribeToCloudWorkspace(
  user: User,
  onPatch: (patch: CloudMergePatch) => void,
  onStatus: (info: { syncedCount: number; lastSyncedAt: string; error?: string }) => void
): Unsubscribe {
  if (!user.emailVerified) {
    return () => {};
  }

  const settingsPath = `users/${user.uid}/profile/settings`;
  const itemsPath = `users/${user.uid}/vaultItems`;

  const unsubSettings = onSnapshot(
    doc(db, 'users', user.uid, 'profile', 'settings'),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const patch: Partial<AssistantSettings> = {
        ownerName: typeof d.ownerName === 'string' ? d.ownerName : undefined,
        honorific: typeof d.honorific === 'string' ? d.honorific : undefined,
        businessName: typeof d.businessName === 'string' ? d.businessName : undefined,
        alertWhatsAppNumber: typeof d.alertWhatsAppNumber === 'string' ? d.alertWhatsAppNumber : undefined,
        currency: typeof d.currency === 'string' ? d.currency : undefined,
        vatEnabled: typeof d.vatEnabled === 'boolean' ? d.vatEnabled : undefined,
        vatRate: typeof d.vatRate === 'number' ? d.vatRate : undefined,
        vatNumber: typeof d.vatNumber === 'string' ? d.vatNumber : undefined,
        bankName: typeof d.bankName === 'string' ? d.bankName : undefined,
        bankAccountHolder: typeof d.bankAccountHolder === 'string' ? d.bankAccountHolder : undefined,
        bankAccountNumber: typeof d.bankAccountNumber === 'string' ? d.bankAccountNumber : undefined,
        bankBranchCode: typeof d.bankBranchCode === 'string' ? d.bankBranchCode : undefined,
        bankAccountType: typeof d.bankAccountType === 'string' ? d.bankAccountType : undefined,
        bankPaymentReferenceHint:
          typeof d.bankPaymentReferenceHint === 'string' ? d.bankPaymentReferenceHint : undefined,
        liveVoiceId: typeof d.liveVoiceId === 'string' ? d.liveVoiceId : undefined,
        speakingRate: typeof d.speakingRate === 'number' ? d.speakingRate : undefined,
        routingProfile:
          d.routingProfile === 'balanced' ||
          d.routingProfile === 'deep_reasoning' ||
          d.routingProfile === 'fast_low_latency'
            ? d.routingProfile
            : undefined,
      };
      const cleaned: Partial<AssistantSettings> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (v !== undefined) (cleaned as Record<string, unknown>)[k] = v;
      }
      if (Object.keys(cleaned).length > 0) {
        onPatch({ settingsPatch: cleaned });
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, settingsPath);
      } catch (e) {
        onStatus({ syncedCount: 0, lastSyncedAt: new Date().toISOString(), error: e instanceof Error ? e.message : String(e) });
      }
    }
  );

  const itemsQuery = query(
    collection(db, 'users', user.uid, 'vaultItems'),
    where('ownerId', '==', user.uid),
    limit(200)
  );

  const unsubItems = onSnapshot(
    itemsQuery,
    (snapshot) => {
      const grouped: Record<CloudVaultKind, Record<string, unknown>[]> = {
        order: [],
        reminder: [],
        contact: [],
        invoice: [],
        expense: [],
        memory: [],
        note: [],
        supplier: [],
        meeting: [],
        habit: [],
        automation: [],
      };

      snapshot.docs.forEach((docSnap) => {
        const d = docSnap.data();
        const kind = d.kind as CloudVaultKind;
        if (kind in grouped && d.payload && typeof d.payload === 'object') {
          grouped[kind].push(d.payload as Record<string, unknown>);
          syncedHashCache.set(
            docSnap.id,
            JSON.stringify([d.kind, d.title, d.status, d.payload])
          );
        }
      });

      if (snapshot.docs.length > 0) {
        onPatch({
          orders: grouped.order as unknown as WhatsAppOrder[],
          reminders: grouped.reminder as unknown as ReminderTask[],
          contacts: grouped.contact as unknown as CrmContact[],
          invoices: grouped.invoice as unknown as InvoiceRecord[],
          expenses: grouped.expense as unknown as ExpenseRecord[],
          memories: grouped.memory as unknown as PersonalMemoryItem[],
          notes: grouped.note as unknown as VaultNote[],
          suppliers: grouped.supplier as unknown as SupplierBlankItem[],
          meetings: grouped.meeting as unknown as MeetingNoteRecord[],
          habits: grouped.habit as unknown as LearnedHabit[],
          automations: grouped.automation as unknown as JarvisAutomation[],
        });
      }

      onStatus({
        syncedCount: snapshot.docs.length,
        lastSyncedAt: new Date().toISOString(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, itemsPath);
      } catch (e) {
        onStatus({ syncedCount: 0, lastSyncedAt: new Date().toISOString(), error: e instanceof Error ? e.message : String(e) });
      }
    }
  );

  return () => {
    unsubSettings();
    unsubItems();
  };
}

export function subscribeFirebaseAuthUser(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(firebaseAuth, cb);
}
