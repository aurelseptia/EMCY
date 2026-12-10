import { db } from '../lib/db';
import { isFirebaseConfigured, firestoreDb } from './firebase';
import { uploadAssetPhoto, uploadInspectionPhoto } from './storageService';
import { deleteDoc, doc, setDoc, writeBatch } from 'firebase/firestore';
import type { Inspection, InspectionResult, SyncQueueItem } from '../types';

export type SyncStatusType = 'Tersimpan lokal' | 'Mengunggah' | 'Tersinkron' | 'Gagal sinkron';

// Ringkasan hasil satu putaran sinkronisasi (revisi UAT M-3).
export interface SyncSummary {
  uploaded: number; // item antrean yang benar-benar terunggah & dihapus dari antrean
  failed: number;   // item yang gagal / tidak bisa diunggah dan TETAP di antrean
  pending: number;  // total item yang masih menunggu di antrean sesudah putaran ini
}

/**
 * Menghapus properti bernilai `undefined` secara rekursif agar aman ditulis ke Firestore
 * (Firestore menolak field `undefined`).
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefined(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

export function isOnlineAndFirebaseReady(): boolean {
  return (
    isFirebaseConfigured() &&
    firestoreDb !== null &&
    (typeof navigator === 'undefined' || navigator.onLine)
  );
}

class SyncService {
  private isSyncing = false;
  private listeners: Array<(status: SyncStatusType) => void> = [];
  private currentStatus: SyncStatusType = 'Tersinkron';

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.syncPendingData();
      });
    }
  }

  public subscribe(callback: (status: SyncStatusType) => void): () => void {
    this.listeners.push(callback);
    callback(this.currentStatus);
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }

  private setStatus(status: SyncStatusType) {
    this.currentStatus = status;
    this.listeners.forEach(cb => cb(status));
  }

  public getStatus(): SyncStatusType {
    return this.currentStatus;
  }

  public async enqueue(
    entityType: SyncQueueItem['entityType'],
    action: SyncQueueItem['action'],
    data: any,
    customId?: string
  ): Promise<void> {
    const entityId =
      customId ||
      data?.id ||
      data?.inspection?.id ||
      `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const queueId = `sync_${entityType}_${entityId}`;
    await db.syncQueue.put({
      id: queueId,
      entityType,
      action,
      data,
      timestamp: Date.now(),
      status: 'pending',
    });
    this.setStatus('Tersimpan lokal');
  }

  public async getPendingEntityIds(entityType: SyncQueueItem['entityType']): Promise<Set<string>> {
    const items = await db.syncQueue
      .where('entityType')
      .equals(entityType)
      .filter(item => item.status === 'pending' && item.action !== 'delete')
      .toArray();

    const ids = new Set<string>();
    for (const item of items) {
      const id = item.data?.id || item.data?.inspection?.id;
      if (typeof id === 'string' && id) {
        ids.add(id);
      }
    }
    return ids;
  }

  public async getPendingCount(): Promise<number> {
    const pendingQueue = await db.syncQueue.where('status').equals('pending').toArray();
    const queuedInspectionIds = new Set(
      pendingQueue
        .filter(item => item.entityType === 'inspections')
        .map(item => item.data?.inspection?.id || item.data?.id)
        .filter(Boolean)
    );
    const unsyncedInspections = await db.inspections
      .filter(i => !i.synced && i.status !== 'draft' && !queuedInspectionIds.has(i.id))
      .count();
    return pendingQueue.length + unsyncedInspections;
  }

  private async processQueueItem(item: SyncQueueItem): Promise<void> {
    if (!firestoreDb) {
      throw new Error('Firestore belum terkonfigurasi.');
    }

    const { entityType, action, data } = item;

    // Kasus khusus: inspeksi beserta seluruh butir jawabannya (inspectionResults) & foto Storage
    if (entityType === 'inspections') {
      if (action === 'delete') {
        const inspId: string = data.id;
        const resultIds: string[] = Array.isArray(data.resultIds) ? data.resultIds : [];
        const batch = writeBatch(firestoreDb);
        batch.delete(doc(firestoreDb, 'inspections', inspId));
        for (const resId of resultIds) {
          batch.delete(doc(firestoreDb, 'inspectionResults', resId));
        }
        await batch.commit();
        return;
      }

      const inspection: Inspection = data.inspection || data;
      let results: InspectionResult[] = Array.isArray(data.results) ? data.results : [];
      if (results.length === 0) {
        results = await db.inspectionResults
          .where('inspectionId')
          .equals(inspection.id)
          .toArray();
      }

      // Unggah foto Base64 yang tertunda ke Firebase Storage terlebih dahulu
      const uploadedResults: InspectionResult[] = [];
      for (const res of results) {
        if (res.photoUrl) {
          const uploaded = await uploadInspectionPhoto(
            inspection.id,
            res.checklistItemId,
            res.photoUrl
          );
          const updatedRes: InspectionResult = {
            ...res,
            photoUrl: uploaded.url,
          };
          if (uploaded.url && uploaded.url !== res.photoUrl) {
            await db.inspectionResults.update(res.id, { photoUrl: uploaded.url });
          }
          uploadedResults.push(updatedRes);
        } else {
          uploadedResults.push(res);
        }
      }

      const syncedInspection: Inspection = { ...inspection, synced: true };
      const batch = writeBatch(firestoreDb);
      batch.set(
        doc(firestoreDb, 'inspections', inspection.id),
        stripUndefined(syncedInspection),
        { merge: true }
      );
      for (const res of uploadedResults) {
        batch.set(
          doc(firestoreDb, 'inspectionResults', res.id),
          stripUndefined(res),
          { merge: true }
        );
      }
      await batch.commit();
      await db.inspections.update(inspection.id, { synced: true });
      return;
    }

    // Kasus khusus: aset dengan foto Base64 yang tertunda
    if (entityType === 'assets' && action !== 'delete') {
      const assetData = { ...data };
      if (assetData.id && assetData.photoUrl) {
        const uploaded = await uploadAssetPhoto(assetData.id, assetData.photoUrl);
        if (uploaded.url && uploaded.url !== assetData.photoUrl) {
          assetData.photoUrl = uploaded.url;
          await db.assets.update(assetData.id, { photoUrl: uploaded.url });
        }
      }
      await setDoc(doc(firestoreDb, 'assets', assetData.id), stripUndefined(assetData), {
        merge: true,
      });
      return;
    }

    // Kasus generik untuk seluruh koleksi lain:
    // assets (delete), inspectionResults, reports, checklistTemplates,
    // inspectionSchedules, maintenanceFollowUps
    const docId: string | undefined = data?.id;
    if (!docId) {
      throw new Error(`Sync queue item ${item.id} tidak memiliki document id.`);
    }

    if (action === 'delete') {
      await deleteDoc(doc(firestoreDb, entityType, docId));
    } else {
      await setDoc(doc(firestoreDb, entityType, docId), stripUndefined(data), { merge: true });
    }
  }

  // Revisi UAT M-3: antrean hanya dikosongkan dan inspeksi hanya ditandai
  // `synced: true` SETELAH tulis ke Firestore benar-benar berhasil. Bila
  // Firebase tidak terkonfigurasi atau tulis gagal, item tetap di antrean,
  // inspeksi tetap `synced: false`, dan ringkasan hasil mencerminkan itu.
  public async syncPendingData(): Promise<SyncSummary> {
    const summary: SyncSummary = { uploaded: 0, failed: 0, pending: 0 };
    if (this.isSyncing) {
      summary.pending = await db.syncQueue.where('status').equals('pending').count();
      return summary;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.setStatus('Tersimpan lokal');
      summary.pending = await db.syncQueue.where('status').equals('pending').count();
      summary.failed = summary.pending;
      return summary;
    }

    this.isSyncing = true;
    this.setStatus('Mengunggah');

    try {
      const firebaseReady = isFirebaseConfigured() && !!firestoreDb;

      // 1. Proses antrean pending satu per satu (berurutan berdasarkan timestamp)
      const pendingItems = await db.syncQueue
        .where('status')
        .equals('pending')
        .sortBy('timestamp');

      for (const item of pendingItems) {
        if (!firebaseReady) {
          // Tidak ada tujuan unggah: jangan hapus antrean, jangan tandai synced.
          summary.failed++;
          continue;
        }
        try {
          await this.processQueueItem(item);
        } catch (err) {
          console.warn(`Sync item failed (${item.entityType}/${item.id}):`, err);
          summary.failed++;
          continue;
        }
        // Tulis berhasil: baru sekarang hapus dari antrean.
        await db.syncQueue.delete(item.id);
        summary.uploaded++;
      }

      // 2. Inspeksi non-draft yang belum synced dan tidak lagi berada di antrean
      //    (mis. dibuat saat online tetapi tulis langsungnya gagal): coba unggah
      //    ulang dari record lokalnya beserta inspectionResults; tandai synced hanya bila berhasil.
      const remainingQueue = await db.syncQueue.where('status').equals('pending').toArray();
      const queuedIds = new Set(
        remainingQueue
          .filter(i => i.entityType === 'inspections')
          .map(i => i.data?.inspection?.id || i.data?.id)
          .filter(Boolean)
      );
      const unsynced = await db.inspections
        .filter(i => !i.synced && i.status !== 'draft')
        .toArray();

      for (const insp of unsynced) {
        if (queuedIds.has(insp.id)) continue; // sudah dihitung pada langkah 1
        if (!firebaseReady) {
          summary.failed++;
          continue;
        }
        try {
          const results = await db.inspectionResults
            .where('inspectionId')
            .equals(insp.id)
            .toArray();
          await this.processQueueItem({
            id: `retry_${insp.id}`,
            entityType: 'inspections',
            action: 'create',
            data: { inspection: insp, results },
            timestamp: Date.now(),
            status: 'pending',
          });
          summary.uploaded++;
        } catch (err) {
          console.warn('Sync inspection failed:', err);
          summary.failed++;
        }
      }

      summary.pending = await db.syncQueue.where('status').equals('pending').count();
      this.setStatus(summary.failed === 0 ? 'Tersinkron' : 'Gagal sinkron');
    } catch (err) {
      console.error('Sync failed:', err);
      this.setStatus('Gagal sinkron');
      summary.failed++;
      summary.pending = await db.syncQueue.where('status').equals('pending').count();
    } finally {
      this.isSyncing = false;
    }
    return summary;
  }
}

export const syncService = new SyncService();
