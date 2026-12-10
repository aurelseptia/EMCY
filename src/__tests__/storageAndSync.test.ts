import { describe, it, expect, beforeEach } from 'vitest';
import {
  CURRENT_RESET_VERSION,
  FRESH_RESET_KEY,
  clearAllLocalData,
  db,
  ensureFreshLocalState,
  seedInitialData,
} from '../lib/db';
import { assetService } from '../services/assetService';
import { inspectionService } from '../services/inspectionService';
import { reportService } from '../services/reportService';
import { stripUndefined, syncService } from '../services/syncService';
import {
  isImageDataUrl,
  uploadAssetPhoto,
  uploadInspectionPhoto,
} from '../services/storageService';

describe('storageService & stripUndefined', () => {
  it('stripUndefined menghapus field undefined secara rekursif tetapi mempertahankan nilai falsy lain', () => {
    const input = {
      a: 1,
      b: undefined,
      c: '',
      d: false,
      e: null,
      nested: { x: 'ok', y: undefined },
      list: [{ id: '1', opt: undefined }],
    };

    expect(stripUndefined(input)).toEqual({
      a: 1,
      c: '',
      d: false,
      e: null,
      nested: { x: 'ok' },
      list: [{ id: '1' }],
    });
  });

  it('mendeteksi data URL gambar dan melakukan fallback aman saat Firebase Storage tidak aktif', async () => {
    const fakeDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const httpsUrl = 'https://firebasestorage.googleapis.com/v0/b/demo/o/photo.jpg';

    expect(isImageDataUrl(fakeDataUrl)).toBe(true);
    expect(isImageDataUrl(httpsUrl)).toBe(false);
    expect(isImageDataUrl(undefined)).toBe(false);

    const offlineInspectionPhoto = await uploadInspectionPhoto('insp-1', 'item-1', fakeDataUrl);
    expect(offlineInspectionPhoto).toEqual({ url: fakeDataUrl, uploaded: false });

    const existingUrl = await uploadAssetPhoto('asset-1', httpsUrl);
    expect(existingUrl).toEqual({ url: httpsUrl, uploaded: true });
  });
});

describe('Offline Sync Queue & Core Services (UAT M-3)', () => {
  beforeEach(async () => {
    await Promise.all([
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
  });

  it('menyimpan inspeksi + results, mengantrekan sync, dan tidak mengosongkan antrean bila Firebase belum siap (UAT M-3)', async () => {
    const asset = await assetService.createAsset({
      code: 'ELK-99',
      name: 'Proyektor Ruang 201',
      category: 'Elektronik',
      location: 'Gedung A Lt. 2',
      status: 'unchecked',
    });

    const template = await assetService.createTemplate(
      {
        name: 'Ceklis Elektronik',
        assetCategory: 'Elektronik',
        frequency: 'weekly',
        createdBy: 'pj-1',
      },
      [
        { question: 'Perangkat menyala normal', isRequired: true },
        { question: 'Kabel aman', isRequired: true },
      ]
    );

    const schedule = await assetService.createSchedule({
      assetId: asset.id,
      templateId: template.id,
      dueDate: '2026-12-10',
      frequency: 'weekly',
      status: 'pending',
    });

    const inspection = await inspectionService.submitInspection({
      scheduleId: schedule.id,
      assetId: asset.id,
      obId: 'ob-1',
      obName: 'Petugas Satu',
      templateId: template.id,
      notes: 'Lampu redup',
      items: [
        {
          checklistItemId: 'item-1',
          question: 'Perangkat menyala normal',
          result: 'needs_repair',
          note: 'Lampu mulai redup',
          photoUrl: 'data:image/jpeg;base64,/9j/4AAQ==',
        },
        {
          checklistItemId: 'item-2',
          question: 'Kabel aman',
          result: 'pass',
        },
      ],
    });

    expect(inspection.overallStatus).toBe('needs_repair');
    expect(inspection.synced).toBe(false);

    // Status aset dan jadwal otomatis terbarui
    const updatedAsset = await assetService.getAssetById(asset.id);
    expect(updatedAsset?.status).toBe('needs_repair');
    const updatedSchedule = await assetService.getScheduleById(schedule.id);
    expect(updatedSchedule?.status).toBe('completed');

    // Detail butir jawaban tersimpan
    const detail = await inspectionService.getInspectionById(inspection.id);
    expect(detail.results).toHaveLength(2);

    // Antrean sinkronisasi berisi aset, template, jadwal, dan inspeksi
    const pendingBefore = await db.syncQueue.count();
    expect(pendingBefore).toBeGreaterThanOrEqual(4);

    // Jalankan syncPendingData tanpa konfigurasi Firebase:
    // UAT M-3: antrean TIDAK boleh dikosongkan dan inspeksi tetap synced = false
    const summary = await syncService.syncPendingData();
    expect(summary.uploaded).toBe(0);
    expect(summary.failed).toBeGreaterThan(0);
    expect(summary.pending).toBe(pendingBefore);

    const storedInspection = await db.inspections.get(inspection.id);
    expect(storedInspection?.synced).toBe(false);
  });

  it('alur tindak lanjut perbaikan memulihkan status aset menjadi good setelah semua kerusakan selesai', async () => {
    const asset = await assetService.createAsset({
      code: 'MBL-10',
      name: 'Meja Kuliah',
      category: 'Bangku/Meja',
      location: 'Ruang 102',
      status: 'unchecked',
    });

    const inspection = await inspectionService.submitInspection({
      assetId: asset.id,
      obId: 'ob-1',
      obName: 'OB A',
      templateId: 'tpl-1',
      items: [
        {
          checklistItemId: 'item-1',
          question: 'Kaki meja kokoh',
          result: 'broken',
          note: 'Kaki patah',
        },
      ],
    });

    const defective = await inspectionService.getDefectiveItems();
    expect(defective).toHaveLength(1);
    expect(defective[0].inspection?.id).toBe(inspection.id);

    await inspectionService.createFollowUp({
      inspectionResultId: defective[0].id,
      inspectionId: inspection.id,
      assetId: asset.id,
      assetName: asset.name,
      assetLocation: asset.location,
      issueDescription: 'Kaki patah',
      followUpNote: 'Sudah dilas ulang',
      status: 'done',
      followUpDate: '2026-12-10',
      pjId: 'pj-1',
      pjName: 'PJ Sarpras',
    });

    const restoredAsset = await assetService.getAssetById(asset.id);
    expect(restoredAsset?.status).toBe('good');
  });

  it('alur laporan mewajibkan tautan tanda tangan Google Drive saat disetujui Ketua Sarpras', async () => {
    const report = await reportService.createReport({
      title: 'Laporan Sarpras Desember 2026',
      period: 'Desember 2026',
      inspectionIds: [],
      createdBy: 'pj-1',
      createdByName: 'PJ Sarpras',
      summary: 'Kondisi umumnya baik.',
    });

    expect(report.reportStatus).toBe('submitted');

    await expect(
      reportService.approveReport(report.id, 'ketua-1', 'Kepala Sarpras', '')
    ).rejects.toThrow(/wajib diisi/i);

    await reportService.approveReport(
      report.id,
      'ketua-1',
      'Kepala Sarpras',
      'https://drive.google.com/file/d/SIGNATURE_ID_123/view'
    );

    const approved = await reportService.getReportById(report.id);
    expect(approved?.reportStatus).toBe('approved');
    expect(approved?.approvedBy).toBe('ketua-1');
  });

  it('ensureFreshLocalState membersihkan semua data lokal & sesi lama satu kali, dan seedInitialData tidak mengisi dummy', async () => {
    localStorage.clear();
    localStorage.setItem('sarpras_current_user', JSON.stringify({ uid: 'old-1' }));
    localStorage.setItem('pwd_old@kampus.ac.id', 'sha256$abc$def');
    await assetService.createAsset({
      code: 'OLD-1',
      name: 'Aset Lama',
      category: 'Elektronik',
      location: 'Gudang',
      status: 'good',
    });

    const didResetFirst = await ensureFreshLocalState();
    expect(didResetFirst).toBe(true);
    expect(localStorage.getItem(FRESH_RESET_KEY)).toBe(CURRENT_RESET_VERSION);
    expect(localStorage.getItem('sarpras_current_user')).toBeNull();
    expect(localStorage.getItem('pwd_old@kampus.ac.id')).toBeNull();
    expect(await db.assets.count()).toBe(0);
    expect(await db.syncQueue.count()).toBe(0);

    // Pemanggilan kedua tidak mereset lagi data baru yang dibuat setelah reset
    await assetService.createAsset({
      code: 'NEW-1',
      name: 'Aset Baru',
      category: 'Elektronik',
      location: 'Ruang 1',
      status: 'unchecked',
    });
    const didResetSecond = await ensureFreshLocalState();
    expect(didResetSecond).toBe(false);
    expect(await db.assets.count()).toBe(1);

    // clearAllLocalData + seedInitialData tidak mengisi data dummy
    await clearAllLocalData();
    await seedInitialData();
    expect(await db.assets.count()).toBe(0);
    expect(await db.inspectionSchedules.count()).toBe(0);
  });

  it('ensureAcChecklistTemplate membuat 7 butir ceklis AC dan dipilih otomatis untuk aset AC', async () => {
    localStorage.removeItem('emcy_deleted_tpl_ac');
    const acTemplate = await assetService.ensureAcChecklistTemplate();
    expect(acTemplate?.id).toBe('tpl-ac');
    expect(acTemplate?.assetCategory).toBe('Elektronik');

    const items = await assetService.getItemsByTemplateId('tpl-ac');
    expect(items).toHaveLength(7);
    expect(items[0].question).toMatch(/AC/i);

    const matched = await assetService.getTemplateByCategory('Elektronik', 'AC Ruang Dosen');
    expect(matched?.id).toBe('tpl-ac');
  });
});
