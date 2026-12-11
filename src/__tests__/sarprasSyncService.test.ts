import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../lib/db';
import {
  assetService,
  DEFAULT_AC_TEMPLATE_ID,
  DEFAULT_DISPENSER_TEMPLATE_ID,
  DEFAULT_ELECTRONICS_TEMPLATE_ID,
  DEFAULT_FURNITURE_TEMPLATE_ID,
  DEFAULT_GENERAL_TEMPLATE_ID,
  DEFAULT_KIPAS_TEMPLATE_ID,
  DEFAULT_KOMPUTER_TEMPLATE_ID,
  DEFAULT_KURSI_TEMPLATE_ID,
  DEFAULT_LEMARI_TEMPLATE_ID,
  DEFAULT_MEJA_TEMPLATE_ID,
  DEFAULT_PAPAN_TULIS_TEMPLATE_ID,
  DEFAULT_PROYEKTOR_TEMPLATE_ID,
} from '../services/assetService';
import {
  buildSarprasAssetId,
  deriveStatusFromSarprasStock,
  mapSarprasStockToAsset,
  sarprasSyncService,
} from '../services/sarprasSyncService';
import type { SarprasLocationDetail, SarprasStock } from '../types/sarpras';

const sampleStock: SarprasStock = {
  id: 88,
  product_id: 5,
  location_id: 17,
  qty: 10,
  condition_good: 7,
  condition_not_good: 2,
  condition_bad: 1,
  year: 2022,
  source: 'Pembelian',
  prodi_tags: ['IF'],
  updated_at: '2026-11-20T08:15:00+07:00',
  product: {
    id: 5,
    code: 'KRS-001',
    name: 'Kursi Chitose',
    category: 'Mebel',
  },
};

const sampleLocation: SarprasLocationDetail = {
  id: 17,
  name: 'Ruang Tata Usaha',
  full_name: 'Kampus 1 - Gedung A - Ruang Tata Usaha',
  parent_id: 6,
  is_room: true,
  unit_id: 1,
  length_m: 4,
  width_m: 5,
  stocks: [sampleStock],
};

describe('sarprasSyncService', () => {
  beforeEach(async () => {
    await db.assets.clear();
    await db.syncQueue.clear();
  });

  it('builds stable asset ID from location_id and product_id', () => {
    expect(buildSarprasAssetId(17, 5)).toBe('sarpras-loc-17-prod-5');
  });

  it('derives AssetStatus from Sarpras stock conditions', () => {
    expect(deriveStatusFromSarprasStock(sampleStock)).toBe('broken');
    expect(
      deriveStatusFromSarprasStock({ ...sampleStock, condition_bad: 0, condition_not_good: 2 })
    ).toBe('needs_repair');
    expect(
      deriveStatusFromSarprasStock({
        ...sampleStock,
        condition_bad: 0,
        condition_not_good: 0,
        condition_good: 10,
      })
    ).toBe('good');
    expect(
      deriveStatusFromSarprasStock({
        ...sampleStock,
        qty: 0,
        condition_bad: 0,
        condition_not_good: 0,
        condition_good: 0,
      })
    ).toBe('unchecked');
  });

  it('maps and syncs Sarpras stocks while preserving existing inspection metadata on re-sync', async () => {
    const first = await sarprasSyncService.syncLocationStocksToAssets(sampleLocation);
    expect(first).toEqual({ imported: 1, updated: 0, total: 1 });

    const assetId = buildSarprasAssetId(17, 5);
    const saved = await db.assets.get(assetId);
    expect(saved).toBeDefined();
    expect(saved?.code).toBe('KRS-001');
    expect(saved?.status).toBe('unchecked');
    expect(saved?.sarprasLocationId).toBe(17);
    expect(saved?.sarprasProductId).toBe(5);
    expect(saved?.sarprasQty).toBe(10);

    // Simulasi aset sudah pernah diinspeksi di EMCY
    await db.assets.update(assetId, {
      status: 'good',
      lastInspectionAt: '2026-12-10T09:00:00.000Z',
      photoUrl: 'https://example.com/photo.jpg',
    });

    const updatedLocation: SarprasLocationDetail = {
      ...sampleLocation,
      stocks: [{ ...sampleStock, qty: 12, condition_good: 10, condition_not_good: 1, condition_bad: 1 }],
    };

    const second = await sarprasSyncService.syncLocationStocksToAssets(updatedLocation);
    expect(second).toEqual({ imported: 0, updated: 1, total: 1 });

    const resynced = await db.assets.get(assetId);
    expect(resynced?.sarprasQty).toBe(12);
    expect(resynced?.status).toBe('good');
    expect(resynced?.photoUrl).toBe('https://example.com/photo.jpg');
    expect(resynced?.createdAt).toBe(saved?.createdAt);
  });

  it('maps stock with missing product summary safely', () => {
    const mapped = mapSarprasStockToAsset(sampleLocation, {
      ...sampleStock,
      product: undefined,
    });
    expect(mapped.code).toBe('SRP-5');
    expect(mapped.name).toBe('Barang #5');
  });

  it('syncs all stocks across multiple rooms with location full_name resolution', async () => {
    const locations = [
      {
        id: 17,
        name: 'Ruang Tata Usaha',
        full_name: 'Kampus 1 - Gedung A - Ruang Tata Usaha',
        parent_id: 6,
        is_room: true,
        unit_id: 1,
        length_m: 4,
        width_m: 5,
      },
    ];

    const stocks: SarprasStock[] = [
      sampleStock,
      {
        ...sampleStock,
        id: 99,
        location_id: 25,
        product_id: 9,
        qty: 3,
        condition_good: 3,
        condition_not_good: 0,
        condition_bad: 0,
        product: { id: 9, code: 'PRJ-01', name: 'Proyektor Epson', category: 'Elektronik' },
        location: { id: 25, name: 'Lab Komputer' },
      },
    ];

    const result = await sarprasSyncService.syncAllStocksToAssets(locations, stocks);
    expect(result).toEqual({ imported: 2, updated: 0, total: 2, roomCount: 2 });

    const asset1 = await db.assets.get(buildSarprasAssetId(17, 5));
    const asset2 = await db.assets.get(buildSarprasAssetId(25, 9));
    expect(asset1?.location).toBe('Kampus 1 - Gedung A - Ruang Tata Usaha');
    expect(asset2?.location).toBe('Lab Komputer');
    expect(asset1?.status).toBe('unchecked');
    expect(asset2?.status).toBe('unchecked');
  });

  it('ensures per-item default checklist templates and auto-matches specific assets', async () => {
    await db.checklistTemplates.clear();
    await db.checklistItems.clear();

    const ensured = await assetService.ensureDefaultChecklistTemplates();
    expect(ensured.map(t => t.id)).toEqual(
      expect.arrayContaining([
        DEFAULT_AC_TEMPLATE_ID,
        DEFAULT_KURSI_TEMPLATE_ID,
        DEFAULT_MEJA_TEMPLATE_ID,
        DEFAULT_LEMARI_TEMPLATE_ID,
        DEFAULT_PAPAN_TULIS_TEMPLATE_ID,
        DEFAULT_PROYEKTOR_TEMPLATE_ID,
        DEFAULT_KIPAS_TEMPLATE_ID,
        DEFAULT_KOMPUTER_TEMPLATE_ID,
        DEFAULT_DISPENSER_TEMPLATE_ID,
        DEFAULT_FURNITURE_TEMPLATE_ID,
        DEFAULT_ELECTRONICS_TEMPLATE_ID,
        DEFAULT_GENERAL_TEMPLATE_ID,
      ])
    );

    expect((await assetService.getTemplateByCategory('Bangku/Meja', 'Kursi Dosen'))?.id).toBe(
      DEFAULT_KURSI_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Bangku/Meja', 'Meja Kuliah'))?.id).toBe(
      DEFAULT_MEJA_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Bangku/Meja', 'Lemari Besi 2 Pintu'))?.id).toBe(
      DEFAULT_LEMARI_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Fasilitas Lainnya', 'Papan Tulis'))?.id).toBe(
      DEFAULT_PAPAN_TULIS_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Elektronik', 'AC Daikin 1 PK'))?.id).toBe(
      DEFAULT_AC_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Elektronik', 'Proyektor Epson'))?.id).toBe(
      DEFAULT_PROYEKTOR_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Elektronik', 'Kipas Angin Dinding'))?.id).toBe(
      DEFAULT_KIPAS_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Elektronik', 'Komputer Lab 01'))?.id).toBe(
      DEFAULT_KOMPUTER_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Elektronik', 'Dispenser Air Mineral'))?.id).toBe(
      DEFAULT_DISPENSER_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Elektronik', 'Speaker Aktif'))?.id).toBe(
      DEFAULT_ELECTRONICS_TEMPLATE_ID
    );
    expect((await assetService.getTemplateByCategory('Fasilitas Lainnya', 'Sofa Tamu'))?.id).toBe(
      DEFAULT_GENERAL_TEMPLATE_ID
    );

    const kursiItems = await assetService.getItemsByTemplateId(DEFAULT_KURSI_TEMPLATE_ID);
    expect(kursiItems.length).toBe(4);
  });
});
