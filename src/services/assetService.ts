import { db } from '../lib/db';
import { isFirebaseConfigured, firestoreDb } from './firebase';
import { uploadAssetPhoto } from './storageService';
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
import type { Asset, ChecklistTemplate, ChecklistItem, InspectionSchedule, User } from '../types';
import { normalizeAssetCategory } from '../lib/assetGrouping';

export const DEFAULT_AC_TEMPLATE_ID = 'tpl-ac';
export const DEFAULT_FURNITURE_TEMPLATE_ID = 'tpl-mebel';
export const DEFAULT_ELECTRONICS_TEMPLATE_ID = 'tpl-elektronik';
export const DEFAULT_GENERAL_TEMPLATE_ID = 'tpl-fasilitas';
export const SKIP_UIM_AUTO_IMPORT_KEY = 'emcy_skip_uim_auto_import';

export const DEFAULT_AC_CHECKLIST_QUESTIONS: Array<{ question: string; isRequired: boolean }> = [
  { question: 'Unit AC menyala normal dan merespons remote control.', isRequired: true },
  { question: 'Hembusan angin terasa dingin dan merata sesuai pengaturan suhu.', isRequired: true },
  { question: 'Tidak ada kebocoran air (menetes) dari unit indoor maupun pipa pembuangan.', isRequired: true },
  { question: 'Filter udara dan kisi-kisi unit indoor bersih serta tidak berdebu tebal.', isRequired: true },
  { question: 'Tidak terdengar suara bising, getaran abnormal, atau bau tidak sedap.', isRequired: true },
  { question: 'Kabel daya, stop kontak, dan sakelar/MCB AC aman serta tidak panas.', isRequired: true },
  { question: 'Unit outdoor (kipas dan kompresor) beroperasi normal tanpa hambatan.', isRequired: true },
];

export const DEFAULT_FURNITURE_CHECKLIST_QUESTIONS: Array<{ question: string; isRequired: boolean }> = [
  { question: 'Rangka dan kaki kursi/meja kokoh, tidak bengkok, patah, atau goyang.', isRequired: true },
  { question: 'Permukaan dudukan, sandaran, atau daun meja utuh (tidak berlubang, retak, atau tajam).', isRequired: true },
  { question: 'Permukaan bersih serta bebas dari coretan, stiker liar, atau noda membandel.', isRequired: true },
  { question: 'Baut, mur, atau sambungan las terpasang lengkap dan tidak longgar.', isRequired: true },
  { question: 'Secara keseluruhan unit layak, nyaman, dan aman digunakan.', isRequired: true },
];

export const DEFAULT_ELECTRONICS_CHECKLIST_QUESTIONS: Array<{ question: string; isRequired: boolean }> = [
  { question: 'Perangkat menyala normal dan seluruh fungsi utama bekerja dengan baik.', isRequired: true },
  { question: 'Kabel daya, steker, dan stop kontak utuh, tidak terkelupas, dan tidak panas.', isRequired: true },
  { question: 'Bodi/casing perangkat utuh, tidak pecah, berlubang, atau berkarat parah.', isRequired: true },
  { question: 'Tidak terdapat suara, getaran, bau hangus, atau indikator error yang tidak normal.', isRequired: true },
  { question: 'Perangkat bersih dari debu tebal dan aman digunakan.', isRequired: true },
];

export const DEFAULT_GENERAL_CHECKLIST_QUESTIONS: Array<{ question: string; isRequired: boolean }> = [
  { question: 'Fisik sarana/fasilitas utuh, tidak patah, berlubang, atau rusak berat.', isRequired: true },
  { question: 'Fungsi utama (pintu, engsel, kunci, papan tulis, lemari, dll.) berjalan lancar.', isRequired: true },
  { question: 'Permukaan bersih dan bebas dari coretan atau kotoran yang mengganggu.', isRequired: true },
  { question: 'Posisi penempatan rapi, stabil, dan tidak membahayakan pengguna ruangan.', isRequired: true },
  { question: 'Secara keseluruhan sarana layak digunakan untuk kegiatan kampus.', isRequired: true },
];

const DEFAULT_TEMPLATE_DEFINITIONS: Array<{
  id: string;
  name: string;
  assetCategory: string;
  frequency: ChecklistTemplate['frequency'];
  deletedStorageKey: string;
  questions: Array<{ question: string; isRequired: boolean }>;
  matchesExisting: (t: ChecklistTemplate) => boolean;
}> = [
  {
    id: DEFAULT_AC_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan AC',
    assetCategory: 'Elektronik',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_ac',
    questions: DEFAULT_AC_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_AC_TEMPLATE_ID || /\bac\b/i.test(t.name),
  },
  {
    id: DEFAULT_FURNITURE_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Mebel (Kursi & Meja)',
    assetCategory: 'Bangku/Meja',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_mebel',
    questions: DEFAULT_FURNITURE_CHECKLIST_QUESTIONS,
    matchesExisting: t =>
      t.id === DEFAULT_FURNITURE_TEMPLATE_ID ||
      normalizeAssetCategory(t.assetCategory) === 'Bangku/Meja',
  },
  {
    id: DEFAULT_ELECTRONICS_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Peralatan Elektronik',
    assetCategory: 'Elektronik',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_elektronik',
    questions: DEFAULT_ELECTRONICS_CHECKLIST_QUESTIONS,
    matchesExisting: t =>
      t.id === DEFAULT_ELECTRONICS_TEMPLATE_ID ||
      (t.id !== DEFAULT_AC_TEMPLATE_ID &&
        !/\bac\b/i.test(t.name) &&
        normalizeAssetCategory(t.assetCategory) === 'Elektronik'),
  },
  {
    id: DEFAULT_GENERAL_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Fasilitas Umum',
    assetCategory: 'Fasilitas Lainnya',
    frequency: 'monthly',
    deletedStorageKey: 'emcy_deleted_tpl_fasilitas',
    questions: DEFAULT_GENERAL_CHECKLIST_QUESTIONS,
    matchesExisting: t =>
      t.id === DEFAULT_GENERAL_TEMPLATE_ID ||
      normalizeAssetCategory(t.assetCategory) === 'Fasilitas Lainnya',
  },
];

export const assetService = {
  // ===================== CRUD SARANA PRASARANA / ASET =====================
  async getAllAssets(): Promise<Asset[]> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snapshot = await getDocs(collection(firestoreDb, 'assets'));
        const cloudAssets = snapshot.docs
          .filter(item => item.id !== '_init' && !item.data()?._placeholder)
          .map(item => ({
            ...item.data(),
            id: item.id,
          })) as Asset[];

        const cloudIds = new Set(cloudAssets.map(a => a.id));
        const pendingIds = await syncService.getPendingEntityIds('assets');
        const localAssets = await db.assets.toArray();
        const staleIds = localAssets
          .filter(local => !cloudIds.has(local.id) && !pendingIds.has(local.id))
          .map(local => local.id);

        await db.transaction('rw', db.assets, async () => {
          if (staleIds.length > 0) {
            await db.assets.bulkDelete(staleIds);
          }
          const safeToPut = cloudAssets.filter(a => !pendingIds.has(a.id));
          if (safeToPut.length > 0) {
            await db.assets.bulkPut(safeToPut);
          }
        });
      } catch (err) {
        console.warn('Firebase assets pull failed, using local cache:', err);
      }
    }

    return await db.assets.orderBy('createdAt').reverse().toArray();
  },

  async getLocalAssets(): Promise<Asset[]> {
    return await db.assets.orderBy('createdAt').reverse().toArray();
  },

  async ensureUimInventoryInFirebase(
    assets: Asset[]
  ): Promise<{ imported: number; skipped: number; migrated: number }> {
    const localRecords = await db.assets.bulkGet(assets.map(asset => asset.id));
    const localMissing = assets.filter((_, index) => !localRecords[index]);
    if (localMissing.length > 0) {
      await db.assets.bulkAdd(localMissing);
    }

    if (!isFirebaseConfigured() || !firestoreDb) {
      throw new Error('Firebase belum dikonfigurasi. Data inventaris tidak dapat disimpan ke cloud.');
    }
    if (typeof navigator === 'undefined' || !navigator.onLine) {
      throw new Error('Koneksi internet diperlukan untuk mengimpor inventaris ke Firebase.');
    }
    if (assets.length === 0) {
      return { imported: 0, skipped: 0, migrated: 0 };
    }

    const firestore = firestoreDb;
    const snapshot = await getDocs(collection(firestore, 'assets'));
    const existingIds = new Set(snapshot.docs.map(item => item.id));
    const newAssets = assets.filter(asset => !existingIds.has(asset.id));
    const legacyAssets = snapshot.docs.filter(item => {
      const data = item.data();
      return item.id.startsWith('uim-k2-') && data.notes?.startsWith('Jumlah tercatat:');
    });

    const writes: Array<{ asset: Asset } | { legacyId: string }> = [
      ...newAssets.map(asset => ({ asset })),
      ...legacyAssets.map(item => ({ legacyId: item.id })),
    ];
    for (let offset = 0; offset < writes.length; offset += 450) {
      const batch = writeBatch(firestore);
      writes.slice(offset, offset + 450).forEach(write => {
        if ('asset' in write) {
          batch.set(doc(firestore, 'assets', write.asset.id), stripUndefined(write.asset));
        } else {
          batch.delete(doc(firestore, 'assets', write.legacyId));
        }
      });
      await batch.commit();
    }

    if (newAssets.length > 0) {
      await db.assets.bulkPut(newAssets);
    }
    if (legacyAssets.length > 0) {
      const legacyIds = legacyAssets.map(item => item.id);
      await db.assets.bulkDelete(legacyIds);
    }

    return {
      imported: newAssets.length,
      skipped: assets.length - newAssets.length,
      migrated: legacyAssets.length,
    };
  },

  async restoreUimInventory(assets: Asset[]): Promise<{ restored: number; added: number }> {
    if (!isFirebaseConfigured() || !firestoreDb) {
      throw new Error('Firebase belum dikonfigurasi. Data awal tidak dapat dipulihkan.');
    }
    if (typeof navigator === 'undefined' || !navigator.onLine) {
      throw new Error('Koneksi internet diperlukan untuk memulihkan data awal.');
    }
    if (assets.length === 0 || assets.some(asset => !asset.id.startsWith('uim-k2-'))) {
      throw new Error('Data pemulihan inventaris UIM tidak valid.');
    }

    const firestore = firestoreDb;
    const snapshot = await getDocs(collection(firestore, 'assets'));
    const existingIds = new Set(snapshot.docs.map(item => item.id));

    for (let offset = 0; offset < assets.length; offset += 450) {
      const batch = writeBatch(firestore);
      assets.slice(offset, offset + 450).forEach(asset => {
        batch.set(doc(firestore, 'assets', asset.id), stripUndefined(asset));
      });
      await batch.commit();
    }

    await db.assets.bulkPut(assets);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SKIP_UIM_AUTO_IMPORT_KEY);
    }

    return {
      restored: assets.length,
      added: assets.filter(asset => !existingIds.has(asset.id)).length,
    };
  },

  /**
   * Menghapus seluruh data sarana prasarana beserta semua tabel terkait
   * (jadwal, inspeksi/penginputan, butir hasil inspeksi, tindak lanjut, laporan,
   * dan antrean sync) di lokal (IndexedDB) maupun Firebase Firestore.
   * Akun pengguna dan template ceklis tetap dipertahankan.
   */
  async deleteAllAssetsAndRelatedData(): Promise<{
    deletedLocal: {
      assets: number;
      schedules: number;
      inspections: number;
      inspectionResults: number;
      followUps: number;
      reports: number;
    };
    deletedCloudDocs: number;
    skippedCloudCollections: string[];
  }> {
    const [assetsCount, schedulesCount, inspectionsCount, resultsCount, followUpsCount, reportsCount] =
      await Promise.all([
        db.assets.count(),
        db.inspectionSchedules.count(),
        db.inspections.count(),
        db.inspectionResults.count(),
        db.maintenanceFollowUps.count(),
        db.reports.count(),
      ]);

    const relatedEntityTypes = new Set([
      'assets',
      'inspectionSchedules',
      'inspections',
      'inspectionResults',
      'maintenanceFollowUps',
      'reports',
    ]);

    await db.transaction(
      'rw',
      [
        db.assets,
        db.inspectionSchedules,
        db.inspections,
        db.inspectionResults,
        db.maintenanceFollowUps,
        db.reports,
        db.syncQueue,
      ],
      async () => {
        await Promise.all([
          db.assets.clear(),
          db.inspectionSchedules.clear(),
          db.inspections.clear(),
          db.inspectionResults.clear(),
          db.maintenanceFollowUps.clear(),
          db.reports.clear(),
        ]);

        const queued = await db.syncQueue.toArray();
        const relatedQueueIds = queued
          .filter(item => relatedEntityTypes.has(item.entityType))
          .map(item => item.id);
        if (relatedQueueIds.length > 0) {
          await db.syncQueue.bulkDelete(relatedQueueIds);
        }
      }
    );

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SKIP_UIM_AUTO_IMPORT_KEY, '1');
    }

    let deletedCloudDocs = 0;
    const skippedCloudCollections: string[] = [];

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      const firestore = firestoreDb;
      const collectionsToClear = [
        'assets',
        'inspectionSchedules',
        'inspections',
        'inspectionResults',
        'maintenanceFollowUps',
        'reports',
      ];

      for (const colName of collectionsToClear) {
        try {
          const snapshot = await getDocs(collection(firestore, colName));
          const docs = snapshot.docs.filter(item => item.id !== '_init');
          for (let offset = 0; offset < docs.length; offset += 450) {
            const batch = writeBatch(firestore);
            docs.slice(offset, offset + 450).forEach(docSnap => {
              batch.delete(doc(firestore, colName, docSnap.id));
            });
            await batch.commit();
            deletedCloudDocs += Math.min(450, docs.length - offset);
          }
        } catch (err) {
          console.warn(`Gagal menghapus koleksi Firestore "${colName}":`, err);
          skippedCloudCollections.push(colName);
        }
      }
    }

    return {
      deletedLocal: {
        assets: assetsCount,
        schedules: schedulesCount,
        inspections: inspectionsCount,
        inspectionResults: resultsCount,
        followUps: followUpsCount,
        reports: reportsCount,
      },
      deletedCloudDocs,
      skippedCloudCollections,
    };
  },

  async getAssetById(id: string): Promise<Asset | undefined> {
    return await db.assets.get(id);
  },

  async createAsset(asset: Omit<Asset, 'id' | 'createdAt'>): Promise<Asset> {
    const id = 'asset-' + Date.now();
    const now = new Date().toISOString();

    let resolvedPhotoUrl = asset.photoUrl;
    if (resolvedPhotoUrl && isOnlineAndFirebaseReady()) {
      const uploaded = await uploadAssetPhoto(id, resolvedPhotoUrl);
      resolvedPhotoUrl = uploaded.url;
    }

    const newAsset: Asset = {
      ...asset,
      photoUrl: resolvedPhotoUrl,
      id,
      createdAt: now,
      updatedAt: now,
    };
    await db.assets.put(newAsset);

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'assets', id), stripUndefined(newAsset));
      } catch (err) {
        console.warn('Firebase asset sync failed, queued for retry:', err);
        await syncService.enqueue('assets', 'create', newAsset, id);
      }
    } else {
      await syncService.enqueue('assets', 'create', newAsset, id);
    }
    return newAsset;
  },

  async updateAsset(id: string, updates: Partial<Asset>): Promise<void> {
    const now = new Date().toISOString();

    let resolvedPhotoUrl = updates.photoUrl;
    if (resolvedPhotoUrl && isOnlineAndFirebaseReady()) {
      const uploaded = await uploadAssetPhoto(id, resolvedPhotoUrl);
      resolvedPhotoUrl = uploaded.url;
    }

    const updateData: Partial<Asset> = {
      ...updates,
      ...(updates.photoUrl !== undefined ? { photoUrl: resolvedPhotoUrl } : {}),
      updatedAt: now,
    };
    await db.assets.update(id, updateData);

    const payload = { id, ...updateData };
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'assets', id), stripUndefined(payload), { merge: true });
      } catch (err) {
        console.warn('Firebase asset update failed, queued for retry:', err);
        await syncService.enqueue('assets', 'update', payload, id);
      }
    } else {
      await syncService.enqueue('assets', 'update', payload, id);
    }
  },

  async updateAssetStatus(assetId: string, status: Asset['status']): Promise<void> {
    await this.updateAsset(assetId, {
      status,
      lastInspectionAt: new Date().toISOString(),
    });
  },

  async deleteAsset(id: string): Promise<void> {
    await db.assets.delete(id);

    // Hapus juga jadwal terkait aset ini
    const relatedSchedules = await db.inspectionSchedules.where('assetId').equals(id).toArray();
    await db.inspectionSchedules.where('assetId').equals(id).delete();

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const batch = writeBatch(firestoreDb);
        batch.delete(doc(firestoreDb, 'assets', id));
        for (const sch of relatedSchedules) {
          batch.delete(doc(firestoreDb, 'inspectionSchedules', sch.id));
        }
        await batch.commit();
      } catch (err) {
        console.warn('Firebase asset delete failed, queued for retry:', err);
        await syncService.enqueue('assets', 'delete', { id }, id);
        for (const sch of relatedSchedules) {
          await syncService.enqueue('inspectionSchedules', 'delete', { id: sch.id }, sch.id);
        }
      }
    } else {
      await syncService.enqueue('assets', 'delete', { id }, id);
      for (const sch of relatedSchedules) {
        await syncService.enqueue('inspectionSchedules', 'delete', { id: sch.id }, sch.id);
      }
    }
  },

  // ===================== CRUD TEMPLATE CEKLIS =====================
  async getAllTemplates(): Promise<ChecklistTemplate[]> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snapshot = await getDocs(collection(firestoreDb, 'checklistTemplates'));
        const cloudTemplates: ChecklistTemplate[] = [];
        const cloudItemsByTemplate: Array<{ templateId: string; items: ChecklistItem[] }> = [];

        for (const item of snapshot.docs) {
          if (item.id === '_init' || item.data()?._placeholder) continue;
          const raw = item.data() as ChecklistTemplate & { items?: ChecklistItem[] };
          const { items, ...templateMeta } = raw;
          cloudTemplates.push({ ...templateMeta, id: item.id });
          if (Array.isArray(items)) {
            cloudItemsByTemplate.push({ templateId: item.id, items });
          }
        }

        const cloudIds = new Set(cloudTemplates.map(t => t.id));
        const pendingIds = await syncService.getPendingEntityIds('checklistTemplates');
        const localTemplates = await db.checklistTemplates.toArray();
        const staleIds = localTemplates
          .filter(local => !cloudIds.has(local.id) && !pendingIds.has(local.id))
          .map(local => local.id);

        await db.transaction('rw', db.checklistTemplates, db.checklistItems, async () => {
          for (const staleId of staleIds) {
            await db.checklistTemplates.delete(staleId);
            await db.checklistItems.where('templateId').equals(staleId).delete();
          }
          const safeTemplates = cloudTemplates.filter(t => !pendingIds.has(t.id));
          if (safeTemplates.length > 0) {
            await db.checklistTemplates.bulkPut(safeTemplates);
          }
          for (const entry of cloudItemsByTemplate) {
            if (pendingIds.has(entry.templateId)) continue;
            await db.checklistItems.where('templateId').equals(entry.templateId).delete();
            if (entry.items.length > 0) {
              await db.checklistItems.bulkPut(entry.items);
            }
          }
        });
      } catch (err) {
        console.warn('Firebase templates pull failed, using local cache:', err);
      }
    }

    return await db.checklistTemplates.orderBy('createdAt').reverse().toArray();
  },

  async ensureDefaultChecklistTemplates(): Promise<ChecklistTemplate[]> {
    const existingTemplates = await this.getAllTemplates();
    const ensured: ChecklistTemplate[] = [];

    for (const def of DEFAULT_TEMPLATE_DEFINITIONS) {
      if (typeof localStorage !== 'undefined' && localStorage.getItem(def.deletedStorageKey) === '1') {
        continue;
      }

      const existing = existingTemplates.find(def.matchesExisting);
      if (existing) {
        ensured.push(existing);
        continue;
      }

      const now = new Date().toISOString();
      const template: ChecklistTemplate = {
        id: def.id,
        name: def.name,
        assetCategory: def.assetCategory,
        frequency: def.frequency,
        createdBy: 'system',
        createdAt: now,
        updatedAt: now,
      };

      const items: ChecklistItem[] = def.questions.map((item, index) => ({
        id: `item-${def.id}-${index + 1}`,
        templateId: def.id,
        question: item.question,
        orderNumber: index + 1,
        isRequired: item.isRequired,
        createdAt: now,
      }));

      await db.transaction('rw', db.checklistTemplates, db.checklistItems, async () => {
        await db.checklistTemplates.put(template);
        await db.checklistItems.where('templateId').equals(def.id).delete();
        await db.checklistItems.bulkPut(items);
      });

      if (isOnlineAndFirebaseReady() && firestoreDb) {
        try {
          await setDoc(
            doc(firestoreDb, 'checklistTemplates', def.id),
            stripUndefined({ ...template, items })
          );
        } catch {
          // Diabaikan jika user bukan PJ/Ketua (izin create template hanya untuk manager)
        }
      }

      existingTemplates.push(template);
      ensured.push(template);
    }

    return ensured;
  },

  async ensureAcChecklistTemplate(): Promise<ChecklistTemplate | null> {
    const ensured = await this.ensureDefaultChecklistTemplates();
    return (
      ensured.find(t => t.id === DEFAULT_AC_TEMPLATE_ID || /\bac\b/i.test(t.name)) || null
    );
  },

  async getTemplateById(id: string): Promise<ChecklistTemplate | undefined> {
    return await db.checklistTemplates.get(id);
  },

  async getTemplateByCategory(
    category: string,
    assetName?: string
  ): Promise<ChecklistTemplate | undefined> {
    const templates = await this.getAllTemplates();
    if (assetName && /\bac\b/i.test(assetName)) {
      const acTemplate = templates.find(
        t => t.id === DEFAULT_AC_TEMPLATE_ID || /\bac\b/i.test(t.name)
      );
      if (acTemplate) return acTemplate;
    }
    const normalizedCategory = normalizeAssetCategory(category);
    const nonAcMatch = templates.find(
      template =>
        template.id !== DEFAULT_AC_TEMPLATE_ID &&
        !/\bac\b/i.test(template.name) &&
        normalizeAssetCategory(template.assetCategory) === normalizedCategory
    );
    if (nonAcMatch) return nonAcMatch;

    return templates.find(
      template => normalizeAssetCategory(template.assetCategory) === normalizedCategory
    );
  },

  async getScheduleById(id: string): Promise<InspectionSchedule | undefined> {
    return await db.inspectionSchedules.get(id);
  },

  async createTemplate(
    template: Omit<ChecklistTemplate, 'id' | 'createdAt'>,
    items: Array<{ question: string; isRequired: boolean }>
  ): Promise<ChecklistTemplate> {
    const templateId = 'tpl-' + Date.now();
    const now = new Date().toISOString();

    const newTemplate: ChecklistTemplate = {
      ...template,
      id: templateId,
      createdAt: now,
      updatedAt: now,
    };

    await db.checklistTemplates.put(newTemplate);

    const checklistItems: ChecklistItem[] = items.map((item, index) => ({
      id: `item-${templateId}-${index + 1}`,
      templateId,
      question: item.question.trim(),
      orderNumber: index + 1,
      isRequired: item.isRequired,
      createdAt: now,
    }));

    await db.checklistItems.bulkAdd(checklistItems);

    const firestorePayload = {
      ...newTemplate,
      items: checklistItems,
    };

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(
          doc(firestoreDb, 'checklistTemplates', templateId),
          stripUndefined(firestorePayload)
        );
      } catch (err) {
        console.warn('Firebase template create failed, queued for retry:', err);
        await syncService.enqueue('checklistTemplates', 'create', firestorePayload, templateId);
      }
    } else {
      await syncService.enqueue('checklistTemplates', 'create', firestorePayload, templateId);
    }

    return newTemplate;
  },

  async updateTemplate(
    templateId: string,
    templateUpdates: Partial<ChecklistTemplate>,
    items?: Array<{ question: string; isRequired: boolean }>
  ): Promise<void> {
    const now = new Date().toISOString();
    await db.checklistTemplates.update(templateId, {
      ...templateUpdates,
      updatedAt: now,
    });

    let checklistItems: ChecklistItem[] | undefined;
    if (items) {
      // Hapus item lama, ganti dengan yang baru
      await db.checklistItems.where('templateId').equals(templateId).delete();
      checklistItems = items.map((item, index) => ({
        id: `item-${templateId}-${index + 1}-${Date.now()}`,
        templateId,
        question: item.question.trim(),
        orderNumber: index + 1,
        isRequired: item.isRequired,
        createdAt: now,
      }));
      await db.checklistItems.bulkAdd(checklistItems);
    }

    const firestorePayload = {
      id: templateId,
      ...templateUpdates,
      updatedAt: now,
      ...(checklistItems ? { items: checklistItems } : {}),
    };

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(
          doc(firestoreDb, 'checklistTemplates', templateId),
          stripUndefined(firestorePayload),
          { merge: true }
        );
      } catch (err) {
        console.warn('Firebase template update failed, queued for retry:', err);
        await syncService.enqueue('checklistTemplates', 'update', firestorePayload, templateId);
      }
    } else {
      await syncService.enqueue('checklistTemplates', 'update', firestorePayload, templateId);
    }
  },

  async deleteTemplate(templateId: string): Promise<void> {
    const matchedDef = DEFAULT_TEMPLATE_DEFINITIONS.find(d => d.id === templateId);
    if (matchedDef && typeof localStorage !== 'undefined') {
      localStorage.setItem(matchedDef.deletedStorageKey, '1');
    }
    await db.checklistTemplates.delete(templateId);
    await db.checklistItems.where('templateId').equals(templateId).delete();
    const relatedSchedules = await db.inspectionSchedules
      .where('templateId')
      .equals(templateId)
      .toArray();
    await db.inspectionSchedules.where('templateId').equals(templateId).delete();

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const batch = writeBatch(firestoreDb);
        batch.delete(doc(firestoreDb, 'checklistTemplates', templateId));
        for (const sch of relatedSchedules) {
          batch.delete(doc(firestoreDb, 'inspectionSchedules', sch.id));
        }
        await batch.commit();
      } catch (err) {
        console.warn('Firebase template delete failed, queued for retry:', err);
        await syncService.enqueue('checklistTemplates', 'delete', { id: templateId }, templateId);
      }
    } else {
      await syncService.enqueue('checklistTemplates', 'delete', { id: templateId }, templateId);
    }
  },

  // ===================== CRUD BUTIR CEKLIS (ITEMS) =====================
  async getItemsByTemplateId(templateId: string): Promise<ChecklistItem[]> {
    return await db.checklistItems
      .where('templateId')
      .equals(templateId)
      .sortBy('orderNumber');
  },

  // ===================== CRUD JADWAL PEMERIKSAAN =====================
  async getAllSchedules(): Promise<InspectionSchedule[]> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snapshot = await getDocs(collection(firestoreDb, 'inspectionSchedules'));
        if (snapshot.empty) {
          // Pastikan koleksi `inspectionSchedules` terbentuk di Firebase Console saat diakses PJ/Ketua
          try {
            await setDoc(doc(firestoreDb, 'inspectionSchedules', '_init'), {
              _placeholder: true,
              createdAt: new Date().toISOString(),
            });
          } catch {
            // Diabaikan jika pengguna adalah OB (tidak memiliki izin create jadwal)
          }
        }
        const cloudSchedules = snapshot.docs
          .filter(item => item.id !== '_init' && !item.data()?._placeholder)
          .map(item => ({
            ...item.data(),
            id: item.id,
          })) as InspectionSchedule[];

        const cloudIds = new Set(cloudSchedules.map(s => s.id));
        const pendingIds = await syncService.getPendingEntityIds('inspectionSchedules');
        const localSchedules = await db.inspectionSchedules.toArray();
        const staleIds = localSchedules
          .filter(local => !cloudIds.has(local.id) && !pendingIds.has(local.id))
          .map(local => local.id);

        await db.transaction('rw', db.inspectionSchedules, async () => {
          if (staleIds.length > 0) {
            await db.inspectionSchedules.bulkDelete(staleIds);
          }
          const safeToPut = cloudSchedules.filter(s => !pendingIds.has(s.id));
          if (safeToPut.length > 0) {
            await db.inspectionSchedules.bulkPut(safeToPut);
          }
        });
      } catch (err) {
        console.warn('Firebase schedules pull failed, using local cache:', err);
      }
    }

    return await db.inspectionSchedules.orderBy('dueDate').toArray();
  },

  async getLocalSchedulesWithDetails(
    forObId?: string
  ): Promise<Array<InspectionSchedule & { asset?: Asset; template?: ChecklistTemplate }>> {
    let schedules = await db.inspectionSchedules.orderBy('dueDate').toArray();
    if (forObId) {
      schedules = schedules.filter(s => !s.assignedTo || s.assignedTo === forObId);
    }

    const assets = await db.assets.toArray();
    const templates = await db.checklistTemplates.toArray();

    const assetMap = new Map(assets.map(a => [a.id, a]));
    const templateMap = new Map(templates.map(t => [t.id, t]));

    return schedules.map(s => ({
      ...s,
      asset: assetMap.get(s.assetId),
      template: templateMap.get(s.templateId),
    }));
  },

  async getSchedulesWithDetails(
    forObId?: string
  ): Promise<Array<InspectionSchedule & { asset?: Asset; template?: ChecklistTemplate }>> {
    await Promise.all([
      this.getAllSchedules(),
      this.getAllAssets(),
      this.ensureDefaultChecklistTemplates(),
    ]);
    return await this.getLocalSchedulesWithDetails(forObId);
  },

  async createSchedule(
    schedule: Omit<InspectionSchedule, 'id' | 'createdAt'>
  ): Promise<InspectionSchedule> {
    const id = 'sch-' + Date.now();
    const now = new Date().toISOString();

    const newSchedule: InspectionSchedule = {
      ...schedule,
      id,
      createdAt: now,
      updatedAt: now,
    };

    await db.inspectionSchedules.put(newSchedule);

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'inspectionSchedules', id), stripUndefined(newSchedule));
      } catch (err) {
        console.warn('Firebase schedule create failed, queued for retry:', err);
        await syncService.enqueue('inspectionSchedules', 'create', newSchedule, id);
      }
    } else {
      await syncService.enqueue('inspectionSchedules', 'create', newSchedule, id);
    }

    return newSchedule;
  },

  async updateSchedule(scheduleId: string, updates: Partial<InspectionSchedule>): Promise<void> {
    const now = new Date().toISOString();
    const updateData = {
      ...updates,
      updatedAt: now,
    };
    await db.inspectionSchedules.update(scheduleId, updateData);

    const payload = { id: scheduleId, ...updateData };
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'inspectionSchedules', scheduleId), stripUndefined(payload), {
          merge: true,
        });
      } catch (err) {
        console.warn('Firebase schedule update failed, queued for retry:', err);
        await syncService.enqueue('inspectionSchedules', 'update', payload, scheduleId);
      }
    } else {
      await syncService.enqueue('inspectionSchedules', 'update', payload, scheduleId);
    }
  },

  async updateScheduleStatus(
    scheduleId: string,
    status: InspectionSchedule['status']
  ): Promise<void> {
    await this.updateSchedule(scheduleId, { status });
  },

  async deleteSchedule(scheduleId: string): Promise<void> {
    await db.inspectionSchedules.delete(scheduleId);

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await deleteDoc(doc(firestoreDb, 'inspectionSchedules', scheduleId));
      } catch (err) {
        console.warn('Firebase schedule delete failed, queued for retry:', err);
        await syncService.enqueue('inspectionSchedules', 'delete', { id: scheduleId }, scheduleId);
      }
    } else {
      await syncService.enqueue('inspectionSchedules', 'delete', { id: scheduleId }, scheduleId);
    }
  },

  // ===================== DAFTAR USER OB =====================
  async getOBUsers(): Promise<User[]> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snapshot = await getDocs(
          query(collection(firestoreDb, 'users'), where('role', '==', 'ob'))
        );
        const cloudUsers = snapshot.docs.map(item => ({
          ...item.data(),
          uid: item.id,
        })) as User[];

        const cloudUids = new Set(cloudUsers.map(u => u.uid));
        const localOBs = await db.users.where('role').equals('ob').toArray();
        const staleUids = localOBs
          .filter(local => !cloudUids.has(local.uid))
          .map(local => local.uid);

        await db.transaction('rw', db.users, async () => {
          if (staleUids.length > 0) {
            await db.users.bulkDelete(staleUids);
          }
          if (cloudUsers.length > 0) {
            await db.users.bulkPut(cloudUsers);
          }
        });
      } catch (err) {
        console.warn('Firebase OB users pull failed, using local cache:', err);
      }
    }

    return await db.users.where('role').equals('ob').toArray();
  },
};
