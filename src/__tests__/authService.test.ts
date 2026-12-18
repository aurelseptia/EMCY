import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../lib/db';
import {
  authService,
  isEmailDomainAllowed,
  isUserApprovedAndActive,
} from '../services/authService';

describe('authService (Registrasi dengan Verifikasi Admin)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await db.users.clear();
  });

  it('menolak pendaftaran mandiri role tinggi dan pendaftaran offline/lokal', async () => {
    await expect(
      authService.register({
        name: 'Calon PJ',
        email: 'pj@mahardika.ac.id',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'pj_sarpras',
      })
    ).rejects.toThrow(/Pendaftaran mandiri dimulai sebagai Petugas Lapangan/i);

    await expect(
      authService.register({
        name: 'Petugas Baru',
        email: 'petugas@mahardika.ac.id',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'ob',
      })
    ).rejects.toThrow(/memerlukan koneksi internet|Pendaftaran lokal dinonaktifkan/i);
  });

  it('menolak login lokal/offline tanpa server autentikasi Firebase', async () => {
    await db.users.put({
      uid: 'local-only-1',
      name: 'Akun Lokal',
      email: 'lokal@mahardika.ac.id',
      role: 'ob',
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem('pwd_lokal@mahardika.ac.id', btoa('Rahasia123'));

    await expect(
      authService.login({ email: 'lokal@mahardika.ac.id', password: 'Rahasia123' })
    ).rejects.toThrow(
      /Login memerlukan koneksi internet|Login lokal dinonaktifkan|Server autentikasi kampus/i
    );
  });

  it('hanya mengizinkan akun berstatus approved dan aktif untuk masuk', () => {
    const base = {
      uid: 'u1',
      name: 'Budi',
      email: 'budi@mahardika.ac.id',
      role: 'ob' as const,
      createdAt: '2026-12-18T00:00:00.000Z',
    };

    expect(isUserApprovedAndActive({ ...base, verificationStatus: 'pending' })).toBe(false);
    expect(isUserApprovedAndActive({ ...base, verificationStatus: 'rejected' })).toBe(false);
    expect(
      isUserApprovedAndActive({ ...base, verificationStatus: 'approved', disabled: true })
    ).toBe(false);
    expect(
      isUserApprovedAndActive({ ...base, verificationStatus: 'approved', disabled: false })
    ).toBe(true);
    // Akun lama sebelum fitur verifikasi (tanpa field verificationStatus) tetap valid
    expect(isUserApprovedAndActive(base)).toBe(true);
  });

  it('memvalidasi allowlist domain email kampus dengan benar', () => {
    expect(isEmailDomainAllowed('petugas@mahardika.ac.id', ['mahardika.ac.id'])).toBe(true);
    expect(isEmailDomainAllowed('PETUGAS@MAHARDIKA.AC.ID', ['mahardika.ac.id'])).toBe(true);
    expect(isEmailDomainAllowed('orangluar@gmail.com', ['mahardika.ac.id'])).toBe(false);
    expect(isEmailDomainAllowed('siapasaja@gmail.com', [])).toBe(true);
  });

  it('memaksa logout dan membersihkan sisa hash sandi lokal bila tidak ada sesi Firebase valid', async () => {
    authService.setCurrentUser({
      uid: 'fake-local-uid',
      name: 'Sesi Lokal Palsu',
      email: 'palsu@gmail.com',
      role: 'ob',
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem('pwd_palsu@gmail.com', 'sha256$abc$def');

    const result = await authService.validateSessionWithCloud();

    expect(result).toBeNull();
    expect(authService.getCurrentUser()).toBeNull();
    expect(localStorage.getItem('pwd_palsu@gmail.com')).toBeNull();
  });

  it('memperbarui nama, nomor WA, dan email petugas lapangan serta menolak WA terlalu pendek', async () => {
    await db.users.put({
      uid: 'ob-edit-1',
      name: 'Petugas Awal',
      email: 'awal@mahardika.ac.id',
      role: 'ob',
      createdAt: '2026-12-10T00:00:00.000Z',
    });

    await expect(
      authService.updateProfile('ob-edit-1', {
        name: 'Budi Santoso',
        email: 'budi@mahardika.ac.id',
        whatsapp: '08123',
      })
    ).rejects.toThrow(/minimal 9 digit/i);

    const updated = await authService.updateProfile('ob-edit-1', {
      name: 'Budi Santoso',
      email: 'budi@mahardika.ac.id',
      whatsapp: '0812-3456-7890',
    });

    expect(updated.uid).toBe('ob-edit-1');
    expect(updated.role).toBe('ob');
    expect(updated.name).toBe('Budi Santoso');
    expect(updated.email).toBe('budi@mahardika.ac.id');
    expect(updated.whatsapp).toBe('081234567890');

    const stored = await db.users.get('ob-edit-1');
    expect(stored?.whatsapp).toBe('081234567890');
    expect(authService.getCurrentUser()?.name).toBe('Budi Santoso');
  });
});
