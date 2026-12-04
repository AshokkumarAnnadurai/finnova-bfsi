import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import admin from 'firebase-admin';
import { buildSeedDatabase } from '../data/seed.js';
import { AuditLog, DatabaseSchema, NotificationItem, UserAccount } from '../types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let firestoreDb: admin.firestore.Firestore | null = null;
let firebaseAuth: admin.auth.Auth | null = null;
let memoryDb: DatabaseSchema | null = null;

function initFirebaseIfConfigured(): void {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey) {
    try {
      if (!admin.apps.length) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId,
            clientEmail,
            privateKey,
          }),
        });
      }
      firestoreDb = admin.firestore();
      firebaseAuth = admin.auth();
      console.log(`[FinNova DB] Connected to Cloud Firestore (project: ${projectId})`);
    } catch (err) {
      console.warn('[FinNova DB] Failed to initialize Firebase Admin, falling back to local DEMO datastore:', err);
      firestoreDb = null;
      firebaseAuth = null;
    }
  } else {
    console.log('[FinNova DB] Running in persistent local DEMO datastore mode (Firestore ready via .env)');
  }
}

initFirebaseIfConfigured();

export function isFirestoreEnabled(): boolean {
  return firestoreDb !== null;
}

export function getFirebaseAuth(): admin.auth.Auth | null {
  return firebaseAuth;
}

function ensureLocalDb(): DatabaseSchema {
  if (memoryDb) return memoryDb;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      memoryDb = JSON.parse(raw) as DatabaseSchema;
      return memoryDb;
    } catch (err) {
      console.warn('[FinNova DB] Corrupt db.json detected, regenerating seed database.', err);
    }
  }

  memoryDb = buildSeedDatabase();
  saveLocalDb();
  return memoryDb;
}

export function saveLocalDb(): void {
  if (!memoryDb) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(memoryDb, null, 2), 'utf-8');
}

export async function getDb(): Promise<DatabaseSchema> {
  const local = ensureLocalDb();
  return local;
}

export async function resetDemoDatabase(): Promise<DatabaseSchema> {
  memoryDb = buildSeedDatabase();
  saveLocalDb();
  if (firestoreDb) {
    await syncAllToFirestore(memoryDb);
  }
  return memoryDb;
}

type CollectionKey = Exclude<keyof DatabaseSchema, 'systemConfig'>;

export async function persistCollectionItem<K extends CollectionKey>(
  collection: K,
  id: string,
  item: DatabaseSchema[K][number]
): Promise<void> {
  saveLocalDb();
  if (firestoreDb) {
    try {
      await firestoreDb.collection(collection).doc(id).set(item as unknown as Record<string, unknown>, { merge: true });
    } catch (err) {
      console.error(`[Firestore] Failed to sync ${collection}/${id}:`, err);
    }
  }
}

export async function deleteCollectionItem<K extends CollectionKey>(
  collection: K,
  id: string
): Promise<void> {
  saveLocalDb();
  if (firestoreDb) {
    try {
      await firestoreDb.collection(collection).doc(id).delete();
    } catch (err) {
      console.error(`[Firestore] Failed to delete ${collection}/${id}:`, err);
    }
  }
}

export async function syncAllToFirestore(db: DatabaseSchema): Promise<void> {
  if (!firestoreDb) return;
  const collections: CollectionKey[] = [
    'users',
    'roles',
    'customers',
    'accounts',
    'transactions',
    'loanApplications',
    'loanRepayments',
    'insurancePolicies',
    'insuranceClaims',
    'payments',
    'complianceCases',
    'notifications',
    'auditLogs',
    'branches',
    'departments',
  ];

  for (const col of collections) {
    const items = db[col] as { id: string }[];
    // Write in batches of 400
    for (let i = 0; i < items.length; i += 400) {
      const batch = firestoreDb.batch();
      const slice = items.slice(i, i + 400);
      for (const item of slice) {
        batch.set(firestoreDb.collection(col).doc(item.id), item as Record<string, unknown>);
      }
      await batch.commit();
    }
  }
  await firestoreDb.collection('systemConfig').doc('default').set(db.systemConfig);
}

export async function recordAuditLog(params: {
  actor: Pick<UserAccount, 'id' | 'name' | 'role'>;
  action: string;
  module: string;
  targetId: string;
  details: string;
}): Promise<AuditLog> {
  const db = await getDb();
  const entry: AuditLog = {
    id: `AUD-${10001 + db.auditLogs.length}`,
    timestamp: new Date().toISOString(),
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: params.action,
    module: params.module,
    targetId: params.targetId,
    details: params.details,
    ipAddress: '127.0.0.1',
  };
  db.auditLogs.unshift(entry);
  await persistCollectionItem('auditLogs', entry.id, entry);
  return entry;
}

export async function pushNotification(params: {
  title: string;
  message: string;
  category: NotificationItem['category'];
  severity: NotificationItem['severity'];
  link: string;
  targetRole?: string;
}): Promise<NotificationItem> {
  const db = await getDb();
  const item: NotificationItem = {
    id: `NTF-${Date.now().toString().slice(-6)}`,
    title: params.title,
    message: params.message,
    category: params.category,
    severity: params.severity,
    read: false,
    link: params.link,
    createdAt: new Date().toISOString(),
    targetRole: params.targetRole || 'all',
  };
  db.notifications.unshift(item);
  await persistCollectionItem('notifications', item.id, item);
  return item;
}
