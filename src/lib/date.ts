/**
 * Memformat string tanggal (YYYY-MM-DD atau ISO string) ke format tanggal Indonesia:
 * "tanggal bulan tahun" (contoh: "10 Desember 2026").
 */
export function formatTanggalIndonesia(dateValue?: string): string {
  if (!dateValue) return '-';
  const trimmed = dateValue.trim();
  if (!trimmed) return '-';

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const parsed = isDateOnly ? new Date(`${trimmed}T00:00:00+07:00`) : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) {
    return dateValue;
  }

  return parsed.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
