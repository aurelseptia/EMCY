import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { db } from '../lib/db';
import { firebaseAuth, firestoreDb, isFirebaseConfigured } from './firebase';
import type { User, UserRole } from '../types';

const STORAGE_KEY = 'sarpras_current_user';
const VALID_ROLES: readonly UserRole[] = ['ob', 'pj_sarpras', 'ketua_sarpras'];

export interface RegisterParams {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
}

export interface LoginParams {
  email: string;
  password: string;
}

export interface UpdateProfileParams {
  name: string;
  email: string;
  whatsapp?: string;
}

function getAllowedEmailDomains(): string[] {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_ALLOWED_EMAIL_DOMAINS
      ? String(import.meta.env.VITE_ALLOWED_EMAIL_DOMAINS)
      : '';
  return raw
    .split(',')
    .map(d => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

export function isEmailDomainAllowed(email: string, allowedDomains = getAllowedEmailDomains()): boolean {
  if (allowedDomains.length === 0) return true;
  const cleanEmail = email.trim().toLowerCase();
  const atIdx = cleanEmail.lastIndexOf('@');
  if (atIdx === -1) return false;
  const domain = cleanEmail.slice(atIdx + 1);
  return allowedDomains.includes(domain);
}

/**
 * Mengecek apakah user boleh mengakses sistem.
 * Akun baru hasil registrasi mandiri berstatus `pending` sampai disetujui Admin (`approved`).
 * Akun lama sebelum fitur ini (tanpa field `verificationStatus`) tetap dianggap `approved`.
 */
export function isUserApprovedAndActive(data: Partial<User> | undefined | null): data is User {
  if (!data) return false;
  if (data.disabled === true) return false;
  if (!data.role || !VALID_ROLES.includes(data.role)) return false;
  const status = data.verificationStatus ?? 'approved';
  return status === 'approved';
}

function clearLocalPasswordHashes(): void {
  if (typeof localStorage === 'undefined') return;
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('pwd_')) {
      keysToRemove.push(key);
    }
  }
  for (const key of keysToRemove) {
    localStorage.removeItem(key);
  }
}

// Terjemahan pesan error ke bahasa Indonesia
export function translateAuthError(error: any): string {
  const code = error?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Jika baru mendaftar, tunggu verifikasi Admin lalu masuk menggunakan akun Anda.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/weak-password':
      return 'Kata sandi minimal harus terdiri dari 8 karakter.';
    case 'auth/user-not-found':
      return 'Akun tidak ditemukan atau Anda tidak memiliki akses ke aplikasi ini.';
    case 'auth/user-disabled':
      return 'Akun Anda telah dinonaktifkan oleh Admin Sarpras kampus.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email atau kata sandi salah, atau akun belum terdaftar.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Silakan coba lagi beberapa saat lagi.';
    case 'auth/network-request-failed':
      return 'Gagal terhubung ke server autentikasi kampus. Periksa koneksi internet Anda.';
    default:
      return error?.message || 'Terjadi kesalahan pada sistem autentikasi.';
  }
}

export const authService = {
  getCurrentUser(): User | null {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  setCurrentUser(user: User | null): void {
    if (user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  },

  /**
   * Pendaftaran akun baru wajib melalui Firebase Auth + Firestore dengan status `pending`.
   * Tidak ada jalur pendaftaran lokal/offline, dan pengguna TIDAK langsung masuk ke aplikasi
   * sebelum diverifikasi & disetujui oleh Admin (Kepala Sarpras).
   */
  async register(params: RegisterParams): Promise<User> {
    const { name, email, password, confirmPassword, role } = params;

    if (!name.trim()) {
      throw new Error('Nama lengkap tidak boleh kosong.');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      throw new Error('Format email tidak valid.');
    }
    if (password.length < 8) {
      throw new Error('Kata sandi harus minimal 8 karakter.');
    }
    if (password !== confirmPassword) {
      throw new Error('Konfirmasi kata sandi tidak cocok.');
    }
    if (role !== 'ob') {
      throw new Error(
        'Pendaftaran mandiri dimulai sebagai Petugas Lapangan (OB). Admin dapat menyesuaikan role saat melakukan verifikasi.'
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!isEmailDomainAllowed(cleanEmail)) {
      const domains = getAllowedEmailDomains().map(d => `@${d}`).join(', ');
      throw new Error(
        `Pendaftaran ditolak. Hanya email resmi kampus (${domains}) yang diizinkan mendaftar.`
      );
    }

    if (!isFirebaseConfigured() || !firebaseAuth || !firestoreDb) {
      throw new Error(
        'Server autentikasi kampus belum terkonfigurasi. Pendaftaran lokal dinonaktifkan.'
      );
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error(
        'Pendaftaran memerlukan koneksi internet untuk mengirim permohonan verifikasi ke Admin kampus.'
      );
    }

    clearLocalPasswordHashes();
    const now = new Date().toISOString();

    let createdUser: import('firebase/auth').User | null = null;
    try {
      const userCredential = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      createdUser = userCredential.user;
      const uid = createdUser.uid;

      const pendingUser: User = {
        uid,
        name: name.trim(),
        email: cleanEmail,
        role: 'ob',
        verificationStatus: 'pending',
        disabled: false,
        createdAt: now,
      };

      await setDoc(doc(firestoreDb, 'users', uid), pendingUser);

      // Langsung sign out agar pendaftar tidak bisa masuk sebelum diverifikasi Admin
      await firebaseSignOut(firebaseAuth).catch(() => {});
      this.setCurrentUser(null);

      return pendingUser;
    } catch (err: any) {
      // Jika penulisan Firestore gagal setelah akun Auth terbuat, hapus akun Auth agar email tidak nyangkut
      if (createdUser) {
        await createdUser.delete().catch(() => {});
      }
      await firebaseSignOut(firebaseAuth).catch(() => {});
      console.error('Firebase Register Error:', err);
      throw new Error(translateAuthError(err));
    }
  },

  /**
   * Login wajib menggunakan Firebase Authentication + verifikasi status persetujuan Admin
   * di Firestore `users/{uid}`. Tidak ada jalur login lokal / offline fallback.
   */
  async login(params: LoginParams): Promise<User> {
    const { email, password } = params;

    if (!email.trim()) {
      throw new Error('Email tidak boleh kosong.');
    }
    if (!password) {
      throw new Error('Kata sandi tidak boleh kosong.');
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!isEmailDomainAllowed(cleanEmail)) {
      const domains = getAllowedEmailDomains().map(d => `@${d}`).join(', ');
      throw new Error(
        `Akses ditolak. Hanya email resmi kampus (${domains}) yang diizinkan masuk.`
      );
    }

    if (!isFirebaseConfigured() || !firebaseAuth || !firestoreDb) {
      throw new Error(
        'Server autentikasi kampus belum terkonfigurasi. Login lokal dinonaktifkan.'
      );
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error(
        'Login memerlukan koneksi internet untuk memverifikasi status akun di server kampus.'
      );
    }

    clearLocalPasswordHashes();

    let uid: string;
    try {
      const userCredential = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
      uid = userCredential.user.uid;
    } catch (err: any) {
      console.error('Firebase Login Error:', err);
      throw new Error(translateAuthError(err));
    }

    let userSnap;
    try {
      userSnap = await getDoc(doc(firestoreDb, 'users', uid));
    } catch (err: any) {
      await firebaseSignOut(firebaseAuth).catch(() => {});
      console.error('Firestore User Verification Error:', err);
      throw new Error(
        'Gagal memverifikasi status akun Anda di server kampus. Pastikan akun Anda sudah disetujui Admin.'
      );
    }

    if (!userSnap.exists()) {
      await firebaseSignOut(firebaseAuth).catch(() => {});
      throw new Error(
        'Data akun tidak ditemukan di daftar petugas kampus. Silakan daftar atau hubungi Admin Sarpras.'
      );
    }

    const rawUserData = { ...userSnap.data(), uid: userSnap.id } as Partial<User>;
    if (!isUserApprovedAndActive(rawUserData)) {
      await firebaseSignOut(firebaseAuth).catch(() => {});

      if (rawUserData.verificationStatus === 'pending') {
        throw new Error(
          'Akun Anda sedang menunggu verifikasi dari Admin (Kepala Sarpras). Silakan tunggu persetujuan sebelum masuk.'
        );
      }
      if (rawUserData.verificationStatus === 'rejected') {
        const reason = rawUserData.rejectionReason ? ` Alasan: ${rawUserData.rejectionReason}` : '';
        throw new Error(`Pendaftaran akun Anda ditolak oleh Admin Sarpras.${reason}`);
      }
      if (rawUserData.disabled) {
        throw new Error('Akun Anda telah dinonaktifkan oleh Admin Sarpras kampus.');
      }
      throw new Error('Role akun Anda tidak valid. Hubungi Admin Sarpras kampus.');
    }

    const userData: User = rawUserData;
    await db.users.put(userData);
    this.setCurrentUser(userData);
    return userData;
  },

  /**
   * Memvalidasi sesi aktif terhadap Firebase Auth & Firestore `users/{uid}`.
   * Bila akun dihapus, dinonaktifkan, masih pending, atau ditolak, otomatis logout.
   */
  async validateSessionWithCloud(): Promise<User | null> {
    clearLocalPasswordHashes();

    const currentUser = this.getCurrentUser();
    if (!currentUser) return null;

    if (!isFirebaseConfigured() || !firebaseAuth || !firestoreDb) {
      await this.logout();
      return null;
    }

    if (typeof firebaseAuth.authStateReady === 'function') {
      await firebaseAuth.authStateReady();
    }

    const activeFirebaseUser = firebaseAuth.currentUser;
    if (!activeFirebaseUser || activeFirebaseUser.uid !== currentUser.uid) {
      await db.users.delete(currentUser.uid).catch(() => {});
      await this.logout();
      return null;
    }

    if (!isEmailDomainAllowed(activeFirebaseUser.email || currentUser.email)) {
      await db.users.delete(currentUser.uid).catch(() => {});
      await this.logout();
      return null;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const userSnap = await getDoc(doc(firestoreDb, 'users', currentUser.uid));
        if (!userSnap.exists()) {
          await db.users.delete(currentUser.uid).catch(() => {});
          await this.logout();
          return null;
        }
        const rawCloudUser = { ...userSnap.data(), uid: userSnap.id } as Partial<User>;
        if (!isUserApprovedAndActive(rawCloudUser)) {
          await db.users.delete(currentUser.uid).catch(() => {});
          await this.logout();
          return null;
        }
        const cloudUser: User = rawCloudUser;
        await db.users.put(cloudUser);
        this.setCurrentUser(cloudUser);
        return cloudUser;
      } catch (err: any) {
        if (err?.code === 'permission-denied') {
          await db.users.delete(currentUser.uid).catch(() => {});
          await this.logout();
          return null;
        }
        console.warn('Validasi sesi ke Firestore dilewati (gangguan jaringan):', err);
      }
    }

    return currentUser;
  },

  async updateProfile(uid: string, updates: UpdateProfileParams): Promise<User> {
    const cleanName = updates.name.trim();
    const cleanEmail = updates.email.trim().toLowerCase();
    const rawWa = (updates.whatsapp || '').trim();
    const cleanWa = rawWa.replace(/[^\d+]/g, '');

    if (!cleanName) {
      throw new Error('Nama lengkap tidak boleh kosong.');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      throw new Error('Format alamat email tidak valid.');
    }
    if (cleanWa && cleanWa.replace(/\D/g, '').length < 9) {
      throw new Error('Nomor WhatsApp minimal 9 digit.');
    }

    const existing = (await db.users.get(uid)) || this.getCurrentUser();
    if (!existing || existing.uid !== uid) {
      throw new Error('Data pengguna tidak ditemukan.');
    }

    const updatedUser: User = {
      ...existing,
      name: cleanName,
      email: cleanEmail,
      whatsapp: cleanWa || undefined,
    };

    await db.users.put(updatedUser);
    this.setCurrentUser(updatedUser);

    if (
      isFirebaseConfigured() &&
      firestoreDb &&
      typeof navigator !== 'undefined' &&
      navigator.onLine
    ) {
      try {
        const payload: Record<string, unknown> = {
          uid: updatedUser.uid,
          role: updatedUser.role,
          name: updatedUser.name,
          email: updatedUser.email,
          whatsapp: cleanWa || '',
          createdAt: updatedUser.createdAt,
        };
        await setDoc(doc(firestoreDb, 'users', uid), payload, { merge: true });
      } catch (err) {
        console.warn('Gagal menyinkronkan perubahan profil ke Firestore:', err);
      }
    }

    return updatedUser;
  },

  async logout(): Promise<void> {
    if (isFirebaseConfigured() && firebaseAuth) {
      try {
        await firebaseSignOut(firebaseAuth);
      } catch (err) {
        console.warn('Firebase signout error:', err);
      }
    }
    clearLocalPasswordHashes();
    this.setCurrentUser(null);
  },
};
