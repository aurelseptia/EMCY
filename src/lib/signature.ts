export function getSignatureImageSource(signature: string): string {
  if (signature.startsWith('data:image/')) {
    return signature;
  }

  let url: URL;
  try {
    url = new URL(signature);
  } catch {
    throw new Error('Masukkan tautan Google Drive yang valid untuk file tanda tangan.');
  }

  if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com') {
    throw new Error('Tanda tangan harus menggunakan tautan file dari Google Drive.');
  }

  const fileId = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] || url.searchParams.get('id');
  if (!fileId) {
    throw new Error('Tautan Google Drive tidak berisi ID file tanda tangan.');
  }

  return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileId)}`;
}
