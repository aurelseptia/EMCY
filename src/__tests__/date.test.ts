import { describe, it, expect } from 'vitest';
import { formatTanggalIndonesia } from '../lib/date';

describe('formatTanggalIndonesia', () => {
  it('memformat tanggal YYYY-MM-DD ke format tanggal bulan tahun Indonesia', () => {
    expect(formatTanggalIndonesia('2026-12-10')).toBe('10 Desember 2026');
    expect(formatTanggalIndonesia('2026-01-05')).toBe('5 Januari 2026');
    expect(formatTanggalIndonesia('2026-08-17')).toBe('17 Agustus 2026');
  });

  it('menangani input kosong atau tidak valid dengan aman', () => {
    expect(formatTanggalIndonesia('')).toBe('-');
    expect(formatTanggalIndonesia(undefined)).toBe('-');
    expect(formatTanggalIndonesia('bukan-tanggal')).toBe('bukan-tanggal');
  });
});
