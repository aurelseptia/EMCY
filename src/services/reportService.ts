import { db } from '../lib/db';
import { firestoreDb } from './firebase';
import { isOnlineAndFirebaseReady, stripUndefined, syncService } from './syncService';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import type { Report, ReportStatus } from '../types';
import { getSignatureImageSource } from '../lib/signature';

export const reportService = {
  async getAllReports(): Promise<Report[]> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snapshot = await getDocs(collection(firestoreDb, 'reports'));
        const cloudReports = snapshot.docs
          .filter(item => item.id !== '_init' && !item.data()?._placeholder)
          .map(item => ({
            ...item.data(),
            id: item.id,
          })) as Report[];

        const cloudIds = new Set(cloudReports.map(r => r.id));
        const pendingIds = await syncService.getPendingEntityIds('reports');
        const localReports = await db.reports.toArray();
        const staleIds = localReports
          .filter(local => !cloudIds.has(local.id) && !pendingIds.has(local.id))
          .map(local => local.id);

        await db.transaction('rw', db.reports, async () => {
          if (staleIds.length > 0) {
            await db.reports.bulkDelete(staleIds);
          }
          const safeToPut = cloudReports.filter(r => !pendingIds.has(r.id));
          if (safeToPut.length > 0) {
            await db.reports.bulkPut(safeToPut);
          }
        });
      } catch (err) {
        console.warn('Firebase reports pull failed, using local cache:', err);
      }
    }

    return await db.reports.orderBy('createdAt').reverse().toArray();
  },

  async getReportById(id: string): Promise<Report | undefined> {
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        const snap = await getDoc(doc(firestoreDb, 'reports', id));
        if (snap.exists()) {
          const cloudReport = { ...snap.data(), id: snap.id } as Report;
          await db.reports.put(cloudReport);
          return cloudReport;
        }
      } catch (err) {
        console.warn('Firebase report pull failed, using local cache:', err);
      }
    }

    return await db.reports.get(id);
  },

  async createReport(params: {
    title: string;
    period: string;
    documentNumber?: string;
    createdByNip?: string;
    inspectionIds: string[];
    createdBy: string;
    createdByName: string;
    summary: string;
    recommendations?: string;
    goodCount?: number;
    needsRepairCount?: number;
    brokenCount?: number;
    totalAssetsCount?: number;
  }): Promise<Report> {
    const now = new Date().toISOString();
    const id = 'rep_' + Date.now();

    // Hitung count jika belum ada
    let goodCount = params.goodCount;
    let needsRepairCount = params.needsRepairCount;
    let brokenCount = params.brokenCount;
    let totalAssetsCount = params.totalAssetsCount;

    if (goodCount === undefined) {
      const allAssets = await db.assets.toArray();
      totalAssetsCount = allAssets.length;
      goodCount = allAssets.filter(a => a.status === 'good').length;
      needsRepairCount = allAssets.filter(a => a.status === 'needs_repair').length;
      brokenCount = allAssets.filter(a => a.status === 'broken').length;
    }

    const report: Report = {
      id,
      title: params.title,
      period: params.period,
      ...(params.documentNumber?.trim() && { documentNumber: params.documentNumber.trim() }),
      ...(params.createdByNip?.trim() && { createdByNip: params.createdByNip.trim() }),
      inspectionIds: params.inspectionIds,
      goodCount,
      needsRepairCount,
      brokenCount,
      totalAssetsCount,
      createdBy: params.createdBy,
      createdByName: params.createdByName,
      reportStatus: 'submitted', // Langsung diajukan ke Ketua Sarpras
      summary: params.summary,
      recommendations: params.recommendations || '',
      createdAt: now,
      updatedAt: now,
    };

    await db.reports.put(report);

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'reports', id), stripUndefined(report));
      } catch (err) {
        console.warn('Firebase report sync failed, queued for retry:', err);
        await syncService.enqueue('reports', 'create', report, id);
      }
    } else {
      await syncService.enqueue('reports', 'create', report, id);
    }

    return report;
  },

  async approveReport(
    reportId: string,
    ketuaId: string,
    ketuaName: string,
    signatureLink: string
  ): Promise<void> {
    if (!signatureLink.trim()) {
      throw new Error('Tautan tanda tangan wajib diisi sebelum menyetujui laporan.');
    }
    getSignatureImageSource(signatureLink.trim());

    const report = await db.reports.get(reportId);
    if (!report) {
      throw new Error('Laporan tidak ditemukan.');
    }
    if (report.reportStatus !== 'submitted') {
      throw new Error('Laporan ini sudah diproses dan tidak lagi menunggu persetujuan.');
    }

    const now = new Date().toISOString();
    const updates = {
      reportStatus: 'approved' as ReportStatus,
      approvedBy: ketuaId,
      approvedByName: ketuaName,
      approvedBySignature: signatureLink.trim(),
      approvedAt: now,
      updatedAt: now,
    };

    await db.reports.update(reportId, updates);

    const payload = { id: reportId, ...updates };
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'reports', reportId), stripUndefined(payload), {
          merge: true,
        });
      } catch (err) {
        console.warn('Firebase approve report update failed, queued for retry:', err);
        await syncService.enqueue('reports', 'update', payload, reportId);
      }
    } else {
      await syncService.enqueue('reports', 'update', payload, reportId);
    }
  },

  async forwardToPrincipal(reportId: string): Promise<void> {
    const now = new Date().toISOString();
    const updates = {
      forwardedToPrincipalAt: now,
      updatedAt: now,
    };

    await db.reports.update(reportId, updates);

    const payload = { id: reportId, ...updates };
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'reports', reportId), stripUndefined(payload), {
          merge: true,
        });
      } catch (err) {
        console.warn('Firebase forward report update failed, queued for retry:', err);
        await syncService.enqueue('reports', 'update', payload, reportId);
      }
    } else {
      await syncService.enqueue('reports', 'update', payload, reportId);
    }
  },

  async updateReport(
    reportId: string,
    updates: Partial<Omit<Report, 'id' | 'createdAt'>>
  ): Promise<void> {
    const now = new Date().toISOString();
    const updateData = {
      ...updates,
      updatedAt: now,
    };

    await db.reports.update(reportId, updateData);

    const payload = { id: reportId, ...updateData };
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'reports', reportId), stripUndefined(payload), {
          merge: true,
        });
      } catch (err) {
        console.warn('Firebase update report failed, queued for retry:', err);
        await syncService.enqueue('reports', 'update', payload, reportId);
      }
    } else {
      await syncService.enqueue('reports', 'update', payload, reportId);
    }
  },

  async updateReportStatus(reportId: string, status: ReportStatus): Promise<void> {
    const now = new Date().toISOString();
    const updates = {
      reportStatus: status,
      updatedAt: now,
    };

    await db.reports.update(reportId, updates);

    const payload = { id: reportId, ...updates };
    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await setDoc(doc(firestoreDb, 'reports', reportId), stripUndefined(payload), {
          merge: true,
        });
      } catch (err) {
        console.warn('Firebase report status update failed, queued for retry:', err);
        await syncService.enqueue('reports', 'update', payload, reportId);
      }
    } else {
      await syncService.enqueue('reports', 'update', payload, reportId);
    }
  },

  async deleteReport(reportId: string): Promise<void> {
    await db.reports.delete(reportId);

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      try {
        await deleteDoc(doc(firestoreDb, 'reports', reportId));
      } catch (err) {
        console.warn('Firebase delete report failed, queued for retry:', err);
        await syncService.enqueue('reports', 'delete', { id: reportId }, reportId);
      }
    } else {
      await syncService.enqueue('reports', 'delete', { id: reportId }, reportId);
    }
  },
};
