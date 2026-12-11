import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/db';
import { normalizeAssetCategory } from '../lib/assetGrouping';
import { firestoreDb } from './firebase';
import { isOnlineAndFirebaseReady, stripUndefined, syncService } from './syncService';
import type { Asset, AssetStatus } from '../types';
import type { SarprasLocation, SarprasLocationDetail, SarprasStock } from '../types/sarpras';

export function buildSarprasAssetId(locationId: number, productId: number): string {
  return `sarpras-loc-${locationId}-prod-${productId}`;
}

export function deriveStatusFromSarprasStock(stock: SarprasStock): AssetStatus {
  if (stock.condition_bad > 0) return 'broken';
  if (stock.condition_not_good > 0) return 'needs_repair';
  if (stock.condition_good > 0) return 'good';
  return 'unchecked';
}

export function mapSarprasStockToAsset(
  location: Pick<SarprasLocationDetail, 'id' | 'name' | 'full_name'>,
  stock: SarprasStock,
  existing?: Asset,
  syncedAt: string = new Date().toISOString()
): Asset {
  const id = buildSarprasAssetId(location.id, stock.product_id);
  const productName = stock.product?.name?.trim() || `Barang #${stock.product_id}`;
  const productCode = stock.product?.code?.trim() || `SRP-${stock.product_id}`;
  const rawCategory = stock.product?.category?.trim() || 'Fasilitas Lainnya';
  const category = normalizeAssetCategory(rawCategory);
  const locationLabel = location.full_name?.trim() || location.name?.trim() || `Lokasi #${location.id}`;

  const summaryParts = [
    `Data Sarpras: ${stock.qty} unit (B:${stock.condition_good}, KB:${stock.condition_not_good}, RB:${stock.condition_bad})`,
  ];
  if (stock.year) {
    summaryParts.push(`Tahun ${stock.year}`);
  }
  if (stock.source) {
    summaryParts.push(stock.source);
  }

  return {
    id,
    code: productCode,
    name: productName,
    category,
    location: locationLabel,
    // Status awal hasil tarik Sarpras selalu 'unchecked' (Belum Diperiksa)
    // sampai petugas mengisi lembar ceklis di EMCY.
    status: existing?.lastInspectionAt ? existing.status : 'unchecked',
    notes: summaryParts.join(' | '),
    photoUrl: existing?.photoUrl,
    lastInspectionAt: existing?.lastInspectionAt,
    sarprasLocationId: location.id,
    sarprasProductId: stock.product_id,
    sarprasQty: stock.qty,
    sarprasConditionGood: stock.condition_good,
    sarprasConditionNotGood: stock.condition_not_good,
    sarprasConditionBad: stock.condition_bad,
    sarprasSyncedAt: syncedAt,
    createdAt: existing?.createdAt || syncedAt,
    updatedAt: syncedAt,
  };
}

export interface SarprasSyncResult {
  imported: number;
  updated: number;
  total: number;
}

export interface SarprasSyncAllResult extends SarprasSyncResult {
  roomCount: number;
}

async function persistMappedAssets(
  mappedAssets: Asset[],
  onBatchProgress?: (saved: number, total: number) => void
): Promise<void> {
  await db.assets.bulkPut(mappedAssets);

  if (isOnlineAndFirebaseReady() && firestoreDb) {
    const firestore = firestoreDb;
    try {
      let saved = 0;
      for (let offset = 0; offset < mappedAssets.length; offset += 450) {
        const chunk = mappedAssets.slice(offset, offset + 450);
        const batch = writeBatch(firestore);
        chunk.forEach(asset => {
          batch.set(doc(firestore, 'assets', asset.id), stripUndefined(asset), { merge: true });
        });
        await batch.commit();
        saved += chunk.length;
        onBatchProgress?.(saved, mappedAssets.length);
      }
    } catch (err) {
      console.warn('Firebase Sarpras sync failed, queued for retry:', err);
      for (const asset of mappedAssets) {
        await syncService.enqueue('assets', 'update', asset, asset.id);
      }
    }
  } else {
    for (const asset of mappedAssets) {
      await syncService.enqueue('assets', 'update', asset, asset.id);
    }
    onBatchProgress?.(mappedAssets.length, mappedAssets.length);
  }
}

export const sarprasSyncService = {
  /**
   * Menyinkronkan daftar stok aset dari satu ruangan Sarpras ke tabel lokal (Dexie)
   * dan Firebase Firestore (jika online). Tidak pernah menulis balik ke API Sarpras.
   */
  async syncLocationStocksToAssets(locationDetail: SarprasLocationDetail): Promise<SarprasSyncResult> {
    const stocks = locationDetail.stocks || [];
    if (stocks.length === 0) {
      return { imported: 0, updated: 0, total: 0 };
    }

    const syncedAt = new Date().toISOString();
    const ids = stocks.map(stock => buildSarprasAssetId(locationDetail.id, stock.product_id));
    const existingRecords = await db.assets.bulkGet(ids);

    let imported = 0;
    let updated = 0;
    const mappedAssets: Asset[] = stocks.map((stock, idx) => {
      const existing = existingRecords[idx];
      if (existing) {
        updated += 1;
      } else {
        imported += 1;
      }
      return mapSarprasStockToAsset(locationDetail, stock, existing, syncedAt);
    });

    await persistMappedAssets(mappedAssets);

    return { imported, updated, total: mappedAssets.length };
  },

  /**
   * Menyinkronkan seluruh stok aset lintas semua ruangan sekaligus menggunakan
   * hasil GET /locations + GET /stocks (hemat kuota rate-limit API Sarpras).
   */
  async syncAllStocksToAssets(
    locations: SarprasLocation[],
    stocks: SarprasStock[],
    onBatchProgress?: (saved: number, total: number) => void
  ): Promise<SarprasSyncAllResult> {
    if (stocks.length === 0) {
      return { imported: 0, updated: 0, total: 0, roomCount: 0 };
    }

    const locationMap = new Map<number, SarprasLocation>(locations.map(loc => [loc.id, loc]));
    const dedupedStocks = new Map<string, SarprasStock>();
    for (const stock of stocks) {
      dedupedStocks.set(buildSarprasAssetId(stock.location_id, stock.product_id), stock);
    }

    const uniqueEntries = Array.from(dedupedStocks.entries());
    const ids = uniqueEntries.map(([id]) => id);
    const existingRecords = await db.assets.bulkGet(ids);
    const syncedAt = new Date().toISOString();
    const roomIds = new Set<number>();

    let imported = 0;
    let updated = 0;
    const mappedAssets: Asset[] = uniqueEntries.map(([, stock], idx) => {
      const existing = existingRecords[idx];
      if (existing) {
        updated += 1;
      } else {
        imported += 1;
      }
      roomIds.add(stock.location_id);

      const loc = locationMap.get(stock.location_id);
      const locationMeta = loc
        ? { id: loc.id, name: loc.name, full_name: loc.full_name }
        : {
            id: stock.location_id,
            name: stock.location?.name || `Lokasi #${stock.location_id}`,
            full_name: stock.location?.name || `Lokasi #${stock.location_id}`,
          };

      return mapSarprasStockToAsset(locationMeta, stock, existing, syncedAt);
    });

    await persistMappedAssets(mappedAssets, onBatchProgress);

    return {
      imported,
      updated,
      total: mappedAssets.length,
      roomCount: roomIds.size,
    };
  },
};
