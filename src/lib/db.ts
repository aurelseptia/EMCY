import Dexie, { type Table } from 'dexie';
import type {
  User,
  Asset,
  ChecklistTemplate,
  ChecklistItem,
  InspectionSchedule,
  Inspection,
  InspectionResult,
  MaintenanceFollowUp,
  Report,
  SyncQueueItem,
} from '../types';

export const FRESH_RESET_KEY = 'emcy_fresh_reset_version';
export const CURRENT_RESET_VERSION = '2026-12-10-fresh-v1';

export class SarprasDatabase extends Dexie {
  users!: Table<User, string>;
  assets!: Table<Asset, string>;
  checklistTemplates!: Table<ChecklistTemplate, string>;
  checklistItems!: Table<ChecklistItem, string>;
  inspectionSchedules!: Table<InspectionSchedule, string>;
  inspections!: Table<Inspection, string>;
  inspectionResults!: Table<InspectionResult, string>;
  reports!: Table<Report, string>;
  maintenanceFollowUps!: Table<MaintenanceFollowUp, string>;
  syncQueue!: Table<SyncQueueItem, string>;

  constructor() {
    super('SarprasCheckDB');
    this.version(1).stores({
      users: 'uid, email, role, createdAt',
      assets: 'id, code, category, status, location, createdAt',
      checklistTemplates: 'id, assetCategory, frequency, createdAt',
      checklistItems: 'id, templateId, orderNumber',
      inspectionSchedules: 'id, assetId, templateId, assignedTo, dueDate, status',
      inspections: 'id, scheduleId, assetId, obId, status, overallStatus, synced, createdAt',
      inspectionResults: 'id, inspectionId, checklistItemId, result, followUpStatus',
      reports: 'id, reportStatus, createdBy, approvedBy, createdAt',
      syncQueue: 'id, entityType, status, timestamp',
    });
    this.version(2).stores({
      maintenanceFollowUps:
        'id, inspectionResultId, inspectionId, assetId, status, followUpDate, pjId, createdAt',
    });
  }
}

export const db = new SarprasDatabase();

/**
 * Menghapus seluruh data lokal (IndexedDB + cache sesi/notifikasi di localStorage)
 * agar sistem benar-benar bersih untuk uji coba ulang dari awal.
 */
export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.users,
      db.assets,
      db.checklistTemplates,
      db.checklistItems,
      db.inspectionSchedules,
      db.inspections,
      db.inspectionResults,
      db.reports,
      db.maintenanceFollowUps,
      db.syncQueue,
    ],
    async () => {
      await Promise.all([
        db.users.clear(),
        db.assets.clear(),
        db.checklistTemplates.clear(),
        db.checklistItems.clear(),
        db.inspectionSchedules.clear(),
        db.inspections.clear(),
        db.inspectionResults.clear(),
        db.reports.clear(),
        db.maintenanceFollowUps.clear(),
        db.syncQueue.clear(),
      ]);
    }
  );

  if (typeof localStorage !== 'undefined') {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        key === 'sarpras_current_user' ||
        key.startsWith('pwd_') ||
        key.startsWith('emcy_schedule_notifications_')
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  }
}

/**
 * Menjalankan pembersihan total satu kali di browser klien ketika versi reset baru diterapkan.
 */
export async function ensureFreshLocalState(): Promise<boolean> {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  const applied = localStorage.getItem(FRESH_RESET_KEY);
  if (applied === CURRENT_RESET_VERSION) {
    return false;
  }

  await clearAllLocalData();
  localStorage.setItem(FRESH_RESET_KEY, CURRENT_RESET_VERSION);
  return true;
}

/**
 * Inisialisasi awal database lokal.
 * Auto-seed data dummy dinonaktifkan agar sistem mulai dalam kondisi benar-benar bersih
 * dan 100% mengikuti data aktual di Firebase Firestore.
 */
export async function seedInitialData(): Promise<void> {
  await ensureFreshLocalState();
}
