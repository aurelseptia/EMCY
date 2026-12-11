import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../lib/db';
import { authService } from '../services/authService';

describe('authService (Revisi UAT M-1 & M-2)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await db.users.clear();
  });

  it('UAT M-1: mengizinkan pendaftaran publik untuk role OB dan menyimpan hash SHA-256', async () => {
    const user = await authService.register({
      name: 'Budi Petugas',
      email: 'budi@kampus.ac.id',
      password: 'Password123',
      confirmPassword: 'Password123',
      role: 'ob',
    });

    expect(user.role).toBe('ob');
    expect(user.email).toBe('budi@kampus.ac.id');

    const storedPwd = localStorage.getItem('pwd_budi@kampus.ac.id');
    expect(storedPwd).toMatch(/^sha256\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  });

  it('UAT M-1: menolak pendaftaran publik untuk role pj_sarpras dan ketua_sarpras', async () => {
    await expect(
      authService.register({
        name: 'Calon PJ',
        email: 'pj@kampus.ac.id',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'pj_sarpras',
      })
    ).rejects.toThrow(/Pendaftaran publik hanya untuk Petugas Lapangan/i);

    await expect(
      authService.register({
        name: 'Calon Ketua',
        email: 'ketua@kampus.ac.id',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'ketua_sarpras',
      })
    ).rejects.toThrow(/Pendaftaran publik hanya untuk Petugas Lapangan/i);
  });

  it('UAT M-2: login lokal memverifikasi sandi dan menolak jika salah atau data sandi hilang', async () => {
    await authService.register({
      name: 'Siti OB',
      email: 'siti@kampus.ac.id',
      password: 'Rahasia123',
      confirmPassword: 'Rahasia123',
      role: 'ob',
    });
    await authService.logout();

    // Sandi salah ditolak
    await expect(
      authService.login({ email: 'siti@kampus.ac.id', password: 'SalahPassword' })
    ).rejects.toThrow(/salah/i);

    // Sandi benar diterima
    const loggedIn = await authService.login({
      email: 'siti@kampus.ac.id',
      password: 'Rahasia123',
    });
    expect(loggedIn.email).toBe('siti@kampus.ac.id');

    // Jika entri sandi lokal dihapus, tidak ada jalur bypass
    localStorage.removeItem('pwd_siti@kampus.ac.id');
    await expect(
      authService.login({ email: 'siti@kampus.ac.id', password: 'Rahasia123' })
    ).rejects.toThrow(/kata sandi lokal tidak ditemukan/i);
  });

  it('UAT M-2: otomatis memigrasikan sandi Base64 lama ke format sha256$ saat login berhasil', async () => {
    await db.users.put({
      uid: 'legacy-1',
      name: 'Legacy User',
      email: 'legacy@kampus.ac.id',
      role: 'ob',
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem('pwd_legacy@kampus.ac.id', btoa('Lama12345'));

    const user = await authService.login({
      email: 'legacy@kampus.ac.id',
      password: 'Lama12345',
    });

    expect(user.uid).toBe('legacy-1');
    const migratedPwd = localStorage.getItem('pwd_legacy@kampus.ac.id');
    expect(migratedPwd).toMatch(/^sha256\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  });

  it('memperbarui nama, nomor WA, dan email petugas lapangan serta menolak WA terlalu pendek', async () => {
    await db.users.put({
      uid: 'ob-edit-1',
      name: 'Petugas Awal',
      email: 'awal@kampus.ac.id',
      role: 'ob',
      createdAt: '2026-12-10T00:00:00.000Z',
    });

    await expect(
      authService.updateProfile('ob-edit-1', {
        name: 'Budi Santoso',
        email: 'budi@kampus.ac.id',
        whatsapp: '08123',
      })
    ).rejects.toThrow(/minimal 9 digit/i);

    const updated = await authService.updateProfile('ob-edit-1', {
      name: 'Budi Santoso',
      email: 'budi@kampus.ac.id',
      whatsapp: '0812-3456-7890',
    });

    expect(updated.uid).toBe('ob-edit-1');
    expect(updated.role).toBe('ob');
    expect(updated.name).toBe('Budi Santoso');
    expect(updated.email).toBe('budi@kampus.ac.id');
    expect(updated.whatsapp).toBe('081234567890');

    const stored = await db.users.get('ob-edit-1');
    expect(stored?.whatsapp).toBe('081234567890');
    expect(authService.getCurrentUser()?.name).toBe('Budi Santoso');
  });
});
