import { getDownloadURL, ref, uploadString } from 'firebase/storage';
import { firebaseStorage, isFirebaseConfigured } from './firebase';

export function isImageDataUrl(value?: string): value is string {
  return typeof value === 'string' && value.startsWith('data:image/');
}

export function isStorageConfigured(): boolean {
  return isFirebaseConfigured() && firebaseStorage !== null;
}

/**
 * Mengunggah foto berformat Base64 Data URL ke Firebase Storage.
 * - Jika nilai bukan Data URL (misalnya sudah berupa URL HTTPS), langsung dikembalikan apa adanya.
 * - Jika Firebase Storage belum dikonfigurasi atau perangkat offline, mengembalikan null
 *   sehingga pemanggil bisa tetap menyimpan Base64 lokal sebagai fallback offline.
 */
export async function uploadDataUrlToStorage(
  dataUrl: string,
  storagePath: string
): Promise<string | null> {
  if (!isImageDataUrl(dataUrl)) {
    return dataUrl;
  }
  if (
    !isStorageConfigured() ||
    !firebaseStorage ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return null;
  }

  const storageRef = ref(firebaseStorage, storagePath);
  await uploadString(storageRef, dataUrl, 'data_url');
  return await getDownloadURL(storageRef);
}

/**
 * Mengunggah foto bukti butir inspeksi ke path terstruktur:
 * `inspections/{inspectionId}/{checklistItemId}.jpg`
 */
export async function uploadInspectionPhoto(
  inspectionId: string,
  checklistItemId: string,
  photoUrl?: string
): Promise<{ url?: string; uploaded: boolean }> {
  if (!photoUrl) {
    return { url: undefined, uploaded: false };
  }
  if (!isImageDataUrl(photoUrl)) {
    return { url: photoUrl, uploaded: true };
  }

  const safeInspectionId = inspectionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeItemId = checklistItemId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const path = `inspections/${safeInspectionId}/${safeItemId}.jpg`;

  try {
    const downloadUrl = await uploadDataUrlToStorage(photoUrl, path);
    if (downloadUrl) {
      return { url: downloadUrl, uploaded: true };
    }
    return { url: photoUrl, uploaded: false };
  } catch (err) {
    console.warn(`Firebase Storage upload failed for ${path}:`, err);
    return { url: photoUrl, uploaded: false };
  }
}

/**
 * Mengunggah foto aset sarana prasarana ke path:
 * `assets/{assetId}.jpg`
 */
export async function uploadAssetPhoto(
  assetId: string,
  photoUrl?: string
): Promise<{ url?: string; uploaded: boolean }> {
  if (!photoUrl) {
    return { url: undefined, uploaded: false };
  }
  if (!isImageDataUrl(photoUrl)) {
    return { url: photoUrl, uploaded: true };
  }

  const safeAssetId = assetId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const path = `assets/${safeAssetId}.jpg`;

  try {
    const downloadUrl = await uploadDataUrlToStorage(photoUrl, path);
    if (downloadUrl) {
      return { url: downloadUrl, uploaded: true };
    }
    return { url: photoUrl, uploaded: false };
  } catch (err) {
    console.warn(`Firebase Storage upload failed for ${path}:`, err);
    return { url: photoUrl, uploaded: false };
  }
}
