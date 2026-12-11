import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../lib/db';
import { assetService, SKIP_UIM_AUTO_IMPORT_KEY } from '../services/assetService';

describe('assetService.deleteAllAssetsAndRelatedData', () => {
  beforeEach(async () => {
    await Promise.all([
      db.users.clear(),
      db.assets.clear(),
      db.checklistTemplates.clear(),
      db.checklistItems.clear(),
      db.inspectionSchedules.clear(),
      db.inspections.clear(),
      db.inspectionResults.clear(),
      db.maintenanceFollowUps.clear(),
      db.reports.clear(),
      db.syncQueue.clear(),
    ]);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SKIP_UIM_AUTO_IMPORT_KEY);
    }
  });

  it('clears all assets and synced operational tables while keeping users and templates', async () => {
    const now = new Date().toISOString();

    await db.users.put({
      uid: 'pj-1',
      name: 'PJ Sarpras',
      email: 'pj@example.com',
      role: 'pj_sarpras',
      createdAt: now,
    });
    await db.checklistTemplates.put({
      id: 'tpl-ac',
      name: 'Ceklis AC',
      assetCategory: 'Elektronik',
      frequency: 'weekly',
      createdBy: 'system',
      createdAt: now,
    });
    await db.checklistItems.put({
      id: 'item-1',
      templateId: 'tpl-ac',
      question: 'AC menyala normal',
      orderNumber: 1,
      isRequired: true,
      createdAt: now,
    });

    await db.assets.bulkPut([
      {
        id: 'sarpras-loc-17-prod-5',
        code: 'KRS-001',
        name: 'Kursi Chitose',
        category: 'Bangku/Meja',
        location: 'Ruang TU',
        status: 'good',
        createdAt: now,
      },
      {
        id: 'asset-manual-1',
        code: 'MAN-001',
        name: 'AC Ruang 1',
        category: 'Elektronik',
        location: 'Ruang 1',
        status: 'needs_repair',
        createdAt: now,
      },
    ]);
    await db.inspectionSchedules.put({
      id: 'sch-1',
      assetId: 'asset-manual-1',
      templateId: 'tpl-ac',
      dueDate: '2026-12-12',
      frequency: 'weekly',
      status: 'pending',
      createdAt: now,
    });
    await db.inspections.put({
      id: 'insp-1',
      scheduleId: 'sch-1',
      assetId: 'asset-manual-1',
      obId: 'ob-1',
      obName: 'Petugas OB',
      startedAt: now,
      status: 'submitted',
      overallStatus: 'needs_repair',
      synced: false,
      createdAt: now,
    });
    await db.inspectionResults.put({
      id: 'res-1',
      inspectionId: 'insp-1',
      checklistItemId: 'item-1',
      question: 'AC menyala normal',
      result: 'needs_repair',
      createdAt: now,
    });
    await db.maintenanceFollowUps.put({
      id: 'fu-1',
      inspectionResultId: 'res-1',
      inspectionId: 'insp-1',
      assetId: 'asset-manual-1',
      assetName: 'AC Ruang 1',
      issueDescription: 'Filter kotor',
      followUpNote: 'Pembersihan filter',
      pjId: 'pj-1',
      pjName: 'PJ Sarpras',
      status: 'in_progress',
      followUpDate: '2026-12-12',
      createdAt: now,
    });
    await db.reports.put({
      id: 'rep-1',
      title: 'Laporan Kerusakan',
      period: 'Desember 2026',
      inspectionIds: ['insp-1'],
      goodCount: 0,
      needsRepairCount: 1,
      brokenCount: 0,
      createdBy: 'pj-1',
      createdByName: 'PJ Sarpras',
      reportStatus: 'submitted',
      summary: 'Ringkasan inspeksi',
      createdAt: now,
      updatedAt: now,
    });
    await db.syncQueue.bulkPut([
      {
        id: 'sq-asset',
        entityType: 'assets',
        action: 'create',
        data: { id: 'asset-manual-1' },
        status: 'pending',
        timestamp: Date.now(),
      },
      {
        id: 'sq-template',
        entityType: 'checklistTemplates',
        action: 'update',
        data: { id: 'tpl-ac' },
        status: 'pending',
        timestamp: Date.now(),
      },
    ]);

    const result = await assetService.deleteAllAssetsAndRelatedData();

    expect(result.deletedLocal).toEqual({
      assets: 2,
      schedules: 1,
      inspections: 1,
      inspectionResults: 1,
      followUps: 1,
      reports: 1,
    });

    expect(await db.assets.count()).toBe(0);
    expect(await db.inspectionSchedules.count()).toBe(0);
    expect(await db.inspections.count()).toBe(0);
    expect(await db.inspectionResults.count()).toBe(0);
    expect(await db.maintenanceFollowUps.count()).toBe(0);
    expect(await db.reports.count()).toBe(0);

    // Users, templates, checklist items, and unrelated sync queue entries remain intact
    expect(await db.users.count()).toBe(1);
    expect(await db.checklistTemplates.count()).toBe(1);
    expect(await db.checklistItems.count()).toBe(1);
    const remainingQueue = await db.syncQueue.toArray();
    expect(remainingQueue.map(q => q.id)).toEqual(['sq-template']);
  });
});
