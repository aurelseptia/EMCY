import { db } from '../lib/db';
import { assetService } from './assetService';
import { firestoreDb } from './firebase';
import { uploadInspectionPhoto } from './storageService';
import { isOnlineAndFirebaseReady, stripUndefined, syncService } from './syncService';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  Inspection,
  InspectionResult,
  ItemResultStatus,
  FollowUpStatus,
  AssetStatus,
  MaintenanceFollowUp,
} from '../types';

export interface SubmitChecklistPayload {
  inspectionId?: string;
  scheduleId?: string;
  assetId: string;
  obId: string;
  obName: string;
  templateId: string;
  notes?: string;
  isDraft?: boolean;
  items: Array<{
    checklistItemId: string;
    question: string;
    result: ItemResultStatus;
    note?: string;
    photoUrl?: string;
  }>;
}

export const inspectionService = {
  // Ambil draft yang sedang aktif untuk aset tertentu atau schedule tertentu
  async getActiveDraft(assetId: string, obId: string): Promise<{
    inspection: Inspection | undefined;
    results: InspectionResult[];
  }> {
    const inspection = await db.inspections
      .where('assetId')
      .equals(assetId)
      .and(i => i.obId === obId && i.status === 'draft')
      .first();

    if (!inspection) {
      return { inspection: undefined, results: [] };
    }

    const results = await db.inspectionResults
      .where('inspectionId')
      .equals(inspection.id)
      .toArray();

    return { inspection, results };
  },

  // Simpan draft secara otomatis (Auto-save) atau manual
  async saveDraft(payload: SubmitChecklistPayload): Promise<Inspection> {
    const now = new Date().toISOString();
    const asset = await assetService.getAssetById(payload.assetId);
    const template = await assetService.getTemplateById(payload.templateId);

    const inspectionId = payload.inspectionId || 'insp_' + Date.now();

    // Tentukan overall status sementara
    let overallStatus: AssetStatus = 'good';
    if (payload.items.some(i => i.result === 'broken')) {
      overallStatus = 'broken';
    } else if (payload.items.some(i => i.result === 'needs_repair')) {
      overallStatus = 'needs_repair';
    }

    const inspection: Inspection = {
      id: inspectionId,
      scheduleId: payload.scheduleId,
      assetId: payload.assetId,
      assetCode: asset?.code,
      assetName: asset?.name,
      assetLocation: asset?.location,
      assetCategory: asset?.category,
      templateId: payload.templateId,
      templateName: template?.name,
      obId: payload.obId,
      obName: payload.obName,
      startedAt: now,
      status: 'draft',
      overallStatus,
      notes: payload.notes || '',
      synced: false,
      createdAt: now,
      updatedAt: now,
    };

    await db.inspections.put(inspection);

    // Simpan item results
    for (const item of payload.items) {
      const resultId = `${inspectionId}_${item.checklistItemId}`;
      const res: InspectionResult = {
        id: resultId,
        inspectionId,
        checklistItemId: item.checklistItemId,
        question: item.question,
        result: item.result,
        note: item.note || '',
        photoUrl: item.photoUrl,
        followUpStatus: item.result !== 'pass' ? 'waiting' : undefined,
        createdAt: now,
        updatedAt: now,
      };
      await db.inspectionResults.put(res);
    }

    return inspection;
  },

  // Kirim hasil pemeriksaan final oleh OB
  async submitInspection(payload: SubmitChecklistPayload): Promise<Inspection> {
    const now = new Date().toISOString();
    const asset = await assetService.getAssetById(payload.assetId);
    const template = await assetService.getTemplateById(payload.templateId);

    const inspectionId = payload.inspectionId || 'insp_' + Date.now();

    // Hitung overall status
    let overallStatus: AssetStatus = 'good';
    if (payload.items.some(i => i.result === 'broken')) {
      overallStatus = 'broken';
    } else if (payload.items.some(i => i.result === 'needs_repair')) {
      overallStatus = 'needs_repair';
    }

    const onlineFirebase = isOnlineAndFirebaseReady();

    // Unggah foto bukti ke Firebase Storage jika online & terkonfigurasi
    const builtResults: InspectionResult[] = [];
    for (const item of payload.items) {
      let resolvedPhotoUrl = item.photoUrl;
      if (resolvedPhotoUrl && onlineFirebase) {
        const uploaded = await uploadInspectionPhoto(
          inspectionId,
          item.checklistItemId,
          resolvedPhotoUrl
        );
        resolvedPhotoUrl = uploaded.url;
      }

      const resultId = `${inspectionId}_${item.checklistItemId}`;
      builtResults.push({
        id: resultId,
        inspectionId,
        checklistItemId: item.checklistItemId,
        question: item.question,
        result: item.result,
        note: item.note || '',
        photoUrl: resolvedPhotoUrl,
        followUpStatus: item.result !== 'pass' ? 'waiting' : undefined,
        createdAt: now,
        updatedAt: now,
      });
    }

    const inspection: Inspection = {
      id: inspectionId,
      scheduleId: payload.scheduleId,
      assetId: payload.assetId,
      assetCode: asset?.code,
      assetName: asset?.name,
      assetLocation: asset?.location,
      assetCategory: asset?.category,
      templateId: payload.templateId,
      templateName: template?.name,
      obId: payload.obId,
      obName: payload.obName,
      startedAt: now,
      submittedAt: now,
      status: 'submitted',
      overallStatus,
      notes: payload.notes || '',
      synced: false, // Baru ditandai true setelah tulis ke Firestore benar-benar sukses
      createdAt: now,
      updatedAt: now,
    };

    await db.inspections.put(inspection);
    await db.inspectionResults.bulkPut(builtResults);

    // Update status aset di sistem
    await assetService.updateAssetStatus(payload.assetId, overallStatus);

    // Update status jadwal jika ada
    if (payload.scheduleId) {
      await assetService.updateScheduleStatus(payload.scheduleId, 'completed');
    }

    // Sinkronkan ke Firestore (header inspeksi + seluruh butir jawaban)
    if (onlineFirebase && firestoreDb) {
      try {
        const syncedInspection: Inspection = { ...inspection, synced: true };
        const batch = writeBatch(firestoreDb);
        batch.set(
          doc(firestoreDb, 'inspections', inspectionId),
          stripUndefined(syncedInspection)
        );
        for (const res of builtResults) {
          batch.set(doc(firestoreDb, 'inspectionResults', res.id), stripUndefined(res));
        }
        await batch.commit();

        inspection.synced = true;
        await db.inspections.update(inspectionId, { synced: true });
      } catch (err) {
        console.warn('Firebase inspection write failed, queued for retry:', err);
        await syncService.enqueue(
          'inspections',
          'create',
          { inspection, results: builtResults },
          inspectionId
        );
      }
    } else {
      await syncService.enqueue(
        'inspections',
        'create',
        { inspection, results: builtResults },
        inspectionId
      );
    }

    return inspection;
  },

  // Ambil semua pemeriksaan untuk OB tertentu (pull dari Firestore saat online)
  async getInspectionsByOB(obId: string): Promise<Inspection[]> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snapshot = await getDocs(
          query(collection(firestoreDb, 'inspections'), where('obId', '==', obId))
        );
        const cloudInspections = snapshot.docs
          .filter(item => item.id !== '_init' && !item.data()?._placeholder)
          .map(item => ({
            ...item.data(),
            id: item.id,
            synced: true,
          })) as Inspection[];

        const cloudIds = new Set(cloudInspections.map(i => i.id));
        const localOBInspections = await db.inspections.where('obId').equals(obId).toArray();
        const protectedIds = new Set(
          localOBInspections.filter(i => !i.synced || i.status === 'draft').map(i => i.id)
        );
        const staleIds = localOBInspections
          .filter(local => !cloudIds.has(local.id) && !protectedIds.has(local.id))
          .map(local => local.id);

        await db.transaction('rw', db.inspections, db.inspectionResults, async () => {
          for (const staleId of staleIds) {
            await db.inspections.delete(staleId);
            await db.inspectionResults.where('inspectionId').equals(staleId).delete();
          }
          const safeToPut = cloudInspections.filter(i => !protectedIds.has(i.id));
          if (safeToPut.length > 0) {
            await db.inspections.bulkPut(safeToPut);
          }
        });
      } catch (err) {
        console.warn('Firebase OB inspections pull failed, using local cache:', err);
      }
    }

    return await db.inspections
      .where('obId')
      .equals(obId)
      .reverse()
      .sortBy('createdAt');
  },

  // Ambil seluruh pemeriksaan untuk PJ Sarpras / Ketua Sarpras (pull dari Firestore saat online)
  async getAllInspections(): Promise<Inspection[]> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snapshot = await getDocs(collection(firestoreDb, 'inspections'));
        const cloudInspections = snapshot.docs
          .filter(item => item.id !== '_init' && !item.data()?._placeholder)
          .map(item => ({
            ...item.data(),
            id: item.id,
            synced: true,
          })) as Inspection[];

        const cloudIds = new Set(cloudInspections.map(i => i.id));
        const localInspections = await db.inspections.toArray();
        const protectedIds = new Set(
          localInspections.filter(i => !i.synced || i.status === 'draft').map(i => i.id)
        );
        const staleIds = localInspections
          .filter(local => !cloudIds.has(local.id) && !protectedIds.has(local.id))
          .map(local => local.id);

        await db.transaction('rw', db.inspections, db.inspectionResults, async () => {
          for (const staleId of staleIds) {
            await db.inspections.delete(staleId);
            await db.inspectionResults.where('inspectionId').equals(staleId).delete();
          }
          const safeToPut = cloudInspections.filter(i => !protectedIds.has(i.id));
          if (safeToPut.length > 0) {
            await db.inspections.bulkPut(safeToPut);
          }
        });
      } catch (err) {
        console.warn('Firebase all inspections pull failed, using local cache:', err);
      }
    }

    return await db.inspections
      .orderBy('createdAt')
      .reverse()
      .toArray();
  },

  async getInspectionById(id: string): Promise<{
    inspection: Inspection | undefined;
    results: InspectionResult[];
  }> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const resultsSnap = await getDocs(
          query(collection(firestoreDb, 'inspectionResults'), where('inspectionId', '==', id))
        );
        const cloudResults = resultsSnap.docs.map(item => ({
          ...item.data(),
          id: item.id,
        })) as InspectionResult[];
        if (cloudResults.length > 0) {
          await db.inspectionResults.bulkPut(cloudResults);
        }
      } catch (err) {
        console.warn('Firebase inspectionResults pull failed, using local cache:', err);
      }
    }

    const inspection = await db.inspections.get(id);
    const results = await db.inspectionResults.where('inspectionId').equals(id).toArray();
    return { inspection, results };
  },

  // Delete Inspection (Ketua Sarpras hak akses)
  async deleteInspection(id: string): Promise<void> {
    const existingResults = await db.inspectionResults.where('inspectionId').equals(id).toArray();
    const resultIds = existingResults.map(r => r.id);

    await db.inspections.delete(id);
    await db.inspectionResults.where('inspectionId').equals(id).delete();

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const batch = writeBatch(firestoreDb);
        batch.delete(doc(firestoreDb, 'inspections', id));
        for (const resId of resultIds) {
          batch.delete(doc(firestoreDb, 'inspectionResults', resId));
        }
        await batch.commit();
      } catch (err) {
        console.warn('Firebase inspection delete failed, queued for retry:', err);
        await syncService.enqueue('inspections', 'delete', { id, resultIds }, id);
      }
    } else {
      await syncService.enqueue('inspections', 'delete', { id, resultIds }, id);
    }
  },

  // Verifikasi oleh Penanggung Jawab Sarpras
  async verifyInspection(inspectionId: string, pjId: string, pjName: string): Promise<void> {
    const now = new Date().toISOString();
    await db.inspections.update(inspectionId, {
      status: 'verified',
      updatedAt: now,
    });

    const results = await db.inspectionResults.where('inspectionId').equals(inspectionId).toArray();
    const updatedResults: InspectionResult[] = [];
    for (const r of results) {
      const updated: InspectionResult = {
        ...r,
        verifiedBy: pjId,
        verifiedByName: pjName,
        verifiedAt: now,
        updatedAt: now,
      };
      await db.inspectionResults.put(updated);
      updatedResults.push(updated);
    }

    const updatedInspection = await db.inspections.get(inspectionId);

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const batch = writeBatch(firestoreDb);
        batch.set(
          doc(firestoreDb, 'inspections', inspectionId),
          stripUndefined({ id: inspectionId, status: 'verified', updatedAt: now }),
          { merge: true }
        );
        for (const r of updatedResults) {
          batch.set(doc(firestoreDb, 'inspectionResults', r.id), stripUndefined(r), {
            merge: true,
          });
        }
        await batch.commit();
      } catch (err) {
        console.warn('Firebase verify update failed, queued for retry:', err);
        if (updatedInspection) {
          await syncService.enqueue(
            'inspections',
            'update',
            { inspection: updatedInspection, results: updatedResults },
            inspectionId
          );
        }
      }
    } else if (updatedInspection) {
      await syncService.enqueue(
        'inspections',
        'update',
        { inspection: updatedInspection, results: updatedResults },
        inspectionId
      );
    }
  },

  // Ambil semua item yang Perlu Perbaikan atau Rusak (pull dari Firestore saat online)
  async getDefectiveItems(): Promise<
    Array<InspectionResult & { inspection?: Inspection; asset?: any }>
  > {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const [defectiveSnap] = await Promise.all([
          getDocs(
            query(
              collection(firestoreDb, 'inspectionResults'),
              where('result', 'in', ['needs_repair', 'broken'])
            )
          ),
          this.getAllInspections(),
        ]);

        const cloudResults = defectiveSnap.docs.map(item => ({
          ...item.data(),
          id: item.id,
        })) as InspectionResult[];
        if (cloudResults.length > 0) {
          await db.inspectionResults.bulkPut(cloudResults);
        }
      } catch (err) {
        console.warn('Firebase defective items pull failed, using local cache:', err);
      }
    }

    const results = await db.inspectionResults
      .filter(r => r.result === 'needs_repair' || r.result === 'broken')
      .toArray();

    const inspectionIds = Array.from(new Set(results.map(r => r.inspectionId)));
    const inspections =
      inspectionIds.length > 0
        ? await db.inspections.where('id').anyOf(inspectionIds).toArray()
        : [];
    const inspectionMap = new Map(inspections.map(i => [i.id, i]));

    return results.map(r => ({
      ...r,
      inspection: inspectionMap.get(r.inspectionId),
    }));
  },

  // Update tindak lanjut oleh PJ Sarpras
  async updateFollowUp(resultId: string, status: FollowUpStatus, note?: string): Promise<void> {
    const now = new Date().toISOString();
    const updateData: Partial<InspectionResult> = {
      followUpStatus: status,
      followUpDate: now,
      updatedAt: now,
    };
    if (note !== undefined) {
      updateData.followUpNote = note;
    }
    await db.inspectionResults.update(resultId, updateData);

    const payload = { id: resultId, ...updateData };
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'inspectionResults', resultId), stripUndefined(payload), {
          merge: true,
        });
      } catch (err) {
        console.warn('Firebase inspectionResult follow-up update failed, queued:', err);
        await syncService.enqueue('inspectionResults', 'update', payload, resultId);
      }
    } else {
      await syncService.enqueue('inspectionResults', 'update', payload, resultId);
    }

    // Cek jika semua item rusak dalam inspeksi sudah selesai
    const item = await db.inspectionResults.get(resultId);
    if (item && status === 'done') {
      const allItemsInInspection = await db.inspectionResults
        .where('inspectionId')
        .equals(item.inspectionId)
        .toArray();
      const stillBroken = allItemsInInspection.some(
        i => i.result !== 'pass' && i.followUpStatus !== 'done'
      );
      if (!stillBroken) {
        const inspection = await db.inspections.get(item.inspectionId);
        if (inspection) {
          // Pulihkan status aset menjadi Baik
          await assetService.updateAssetStatus(inspection.assetId, 'good');
        }
      }
    }
  },

  // ===================== CRUD MAINTENANCE FOLLOW UPS =====================
  async getAllFollowUps(): Promise<MaintenanceFollowUp[]> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snapshot = await getDocs(collection(firestoreDb, 'maintenanceFollowUps'));
        const cloudFollowUps = snapshot.docs
          .filter(item => item.id !== '_init' && !item.data()?._placeholder)
          .map(item => ({
            ...item.data(),
            id: item.id,
          })) as MaintenanceFollowUp[];

        const cloudIds = new Set(cloudFollowUps.map(f => f.id));
        const pendingIds = await syncService.getPendingEntityIds('maintenanceFollowUps');
        const localFollowUps = await db.maintenanceFollowUps.toArray();
        const staleIds = localFollowUps
          .filter(local => !cloudIds.has(local.id) && !pendingIds.has(local.id))
          .map(local => local.id);

        await db.transaction('rw', db.maintenanceFollowUps, async () => {
          if (staleIds.length > 0) {
            await db.maintenanceFollowUps.bulkDelete(staleIds);
          }
          const safeToPut = cloudFollowUps.filter(f => !pendingIds.has(f.id));
          if (safeToPut.length > 0) {
            await db.maintenanceFollowUps.bulkPut(safeToPut);
          }
        });
      } catch (err) {
        console.warn('Firebase followUps pull failed, using local cache:', err);
      }
    }

    return await db.maintenanceFollowUps.orderBy('createdAt').reverse().toArray();
  },

  async createFollowUp(
    params: Omit<MaintenanceFollowUp, 'id' | 'createdAt'>
  ): Promise<MaintenanceFollowUp> {
    const id = 'mfu-' + Date.now();
    const now = new Date().toISOString();

    const followUp: MaintenanceFollowUp = {
      ...params,
      id,
      createdAt: now,
      updatedAt: now,
    };

    await db.maintenanceFollowUps.put(followUp);

    // Update status di inspectionResult juga jika ada
    if (params.inspectionResultId) {
      await this.updateFollowUp(params.inspectionResultId, params.status, params.followUpNote);
    }

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'maintenanceFollowUps', id), stripUndefined(followUp));
      } catch (err) {
        console.warn('Firebase followUp sync failed, queued for retry:', err);
        await syncService.enqueue('maintenanceFollowUps', 'create', followUp, id);
      }
    } else {
      await syncService.enqueue('maintenanceFollowUps', 'create', followUp, id);
    }

    return followUp;
  },

  async updateFollowUpItem(id: string, updates: Partial<MaintenanceFollowUp>): Promise<void> {
    const now = new Date().toISOString();
    const updateData = {
      ...updates,
      updatedAt: now,
    };
    await db.maintenanceFollowUps.update(id, updateData);

    const followUp = await db.maintenanceFollowUps.get(id);
    if (followUp && followUp.inspectionResultId && updates.status) {
      await this.updateFollowUp(followUp.inspectionResultId, updates.status, updates.followUpNote);
    }

    const payload = { id, ...updateData };
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'maintenanceFollowUps', id), stripUndefined(payload), {
          merge: true,
        });
      } catch (err) {
        console.warn('Firebase followUp update failed, queued for retry:', err);
        await syncService.enqueue('maintenanceFollowUps', 'update', payload, id);
      }
    } else {
      await syncService.enqueue('maintenanceFollowUps', 'update', payload, id);
    }
  },

  async deleteFollowUp(id: string): Promise<void> {
    await db.maintenanceFollowUps.delete(id);

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await deleteDoc(doc(firestoreDb, 'maintenanceFollowUps', id));
      } catch (err) {
        console.warn('Firebase followUp delete failed, queued for retry:', err);
        await syncService.enqueue('maintenanceFollowUps', 'delete', { id }, id);
      }
    } else {
      await syncService.enqueue('maintenanceFollowUps', 'delete', { id }, id);
    }
  },
};
