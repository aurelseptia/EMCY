import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/db';
import { normalizeAssetCategory } from '../lib/assetGrouping';
import { firestoreDb } from './firebase';
import { isOnlineAndFirebaseReady, stripUndefined, syncService } from './syncService';
import type { Asset, AssetStatus } from '../types';
import type { SarprasLocationDetail, SarprasStock } from '../types/sarpras';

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
    `Sarpras: ${stock.qty} unit (B:${stock.condition_good}, KB:${stock.condition_not_good}, RB:${stock.condition_bad})`,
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
    status: existing?.lastInspectionAt ? existing.status : deriveStatusFromSarprasStock(stock),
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

    await db.assets.bulkPut(mappedAssets);

    if (isOnlineAndFirebaseReady() && firestoreDb) {
      const firestore = firestoreDb;
      try {
        for (let offset = 0; offset < mappedAssets.length; offset += 450) {
          const batch = writeBatch(firestore);
          mappedAssets.slice(offset, offset + 450).forEach(asset => {
            batch.set(doc(firestore, 'assets', asset.id), stripUndefined(asset), { merge: true });
          });
          await batch.commit();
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
    }

    return { imported, updated, total: mappedAssets.length };
  },
};
