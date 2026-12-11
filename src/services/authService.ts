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

// --- Penyimpanan kata sandi lokal (revisi UAT M-2) ---
// Format baru: `sha256$<salt hex>$<hash hex>` — SHA-256 atas `${salt}:${password}`
// dengan salt acak 16 byte per pengguna. Entri lama berformat Base64 (btoa)
// tetap dikenali saat login dan langsung dimigrasikan ke format baru bila cocok.
const PWD_PREFIX = 'sha256$';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

// SHA-256 murni (fallback bila crypto.subtle tidak tersedia, mis. origin non-HTTPS).
function sha256HexPure(input: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 4, bitLen >>> 0);
  dv.setUint32(padded.length - 8, Math.floor(bitLen / 4294967296));
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let block = 0; block < padded.length; block += 64) {
    for (let t = 0; t < 16; t++) w[t] = dv.getUint32(block + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return bytesToHex(new Uint8Array(digest));
  }
  return sha256HexPure(input);
}

async function hashPasswordForStorage(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const hash = await sha256Hex(`${salt}:${password}`);
  return `${PWD_PREFIX}${salt}$${hash}`;
}

// Hasil verifikasi entri sandi tersimpan terhadap sandi yang dimasukkan.
type StoredPasswordCheck = 'match' | 'legacy-match' | 'mismatch';

async function checkStoredPassword(stored: string, password: string): Promise<StoredPasswordCheck> {
  if (stored.startsWith(PWD_PREFIX)) {
    const [, salt, expected] = stored.split('$');
    if (!salt || !expected) return 'mismatch';
    const actual = await sha256Hex(`${salt}:${password}`);
    return actual === expected ? 'match' : 'mismatch';
  }
  // Entri lama (Base64) dari versi sebelum revisi UAT M-2.
  return stored === btoa(password) ? 'legacy-match' : 'mismatch';
}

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

// Terjemahan pesan error ke bahasa Indonesia
export function translateAuthError(error: any): string {
  const code = error?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/weak-password':
      return 'Kata sandi minimal harus terdiri dari 8 karakter.';
    case 'auth/user-not-found':
      return 'Akun dengan email ini tidak ditemukan.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email atau kata sandi yang Anda masukkan salah.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Silakan coba lagi beberapa saat lagi.';
    case 'auth/network-request-failed':
      return 'Koneksi jaringan terputus. Menggunakan penyimpanan offline.';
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

  async register(params: RegisterParams): Promise<User> {
    const { name, email, password, confirmPassword, role } = params;

    // 1. Validasi Input
    if (!name.trim()) {
      throw new Error('Nama lengkap tidak boleh kosong.');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new Error('Format email tidak valid.');
    }
    if (password.length < 8) {
      throw new Error('Kata sandi harus minimal 8 karakter.');
    }
    if (password !== confirmPassword) {
      throw new Error('Konfirmasi kata sandi tidak cocok.');
    }
    if (!role || !['ob', 'pj_sarpras', 'ketua_sarpras'].includes(role)) {
      throw new Error('Role wajib dipilih.');
    }
    // Revisi UAT M-1: pendaftaran publik hanya untuk Petugas Lapangan (OB).
    // Akun PJ Sarpras / Kepala Sarpras dibuat atau dinaikkan rolenya oleh admin
    // (edit field `role` pada record user di Firestore `users` / IndexedDB `users`),
    // supaya siapa pun tidak bisa membuat akun role tinggi sendiri.
    if (role !== 'ob') {
      throw new Error('Pendaftaran publik hanya untuk Petugas Lapangan (OB). Akun Penanggung Jawab / Kepala Sarpras dibuat oleh admin.');
    }

    const cleanEmail = email.trim().toLowerCase();
    const now = new Date().toISOString();
    let uid = 'user_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);

    // 2. Cek apakah email sudah terdaftar di IndexedDB lokal
    const existingLocalUser = await db.users.where('email').equals(cleanEmail).first();
    if (existingLocalUser) {
      throw new Error('Email ini sudah terdaftar. Silakan gunakan email lain atau masuk.');
    }

    // 3. Jika Firebase terkonfigurasi & online, buat akun di Firebase Auth
    if (isFirebaseConfigured() && firebaseAuth && firestoreDb && navigator.onLine) {
      try {
        const userCredential = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
        uid = userCredential.user.uid;

        // Simpan ke Firestore
        await setDoc(doc(firestoreDb, 'users', uid), {
          uid,
          name: name.trim(),
          email: cleanEmail,
          role,
          createdAt: now,
        });
      } catch (err: any) {
        console.error('Firebase Register Error:', err);
        throw new Error(translateAuthError(err));
      }
    }

    const newUser: User = {
      uid,
      name: name.trim(),
      email: cleanEmail,
      role,
      createdAt: now,
    };

    // 4. Simpan ke IndexedDB lokal untuk offline-first
    await db.users.put(newUser);
    // Simpan hash kata sandi (SHA-256 + salt) di storage lokal untuk offline login
    localStorage.setItem(`pwd_${cleanEmail}`, await hashPasswordForStorage(password));

    // 5. Langsung set user aktif (login)
    this.setCurrentUser(newUser);

    return newUser;
  },

  async login(params: LoginParams): Promise<User> {
    const { email, password } = params;

    if (!email.trim()) {
      throw new Error('Email tidak boleh kosong.');
    }
    if (!password) {
      throw new Error('Kata sandi tidak boleh kosong.');
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Coba Firebase jika online & terkonfigurasi
    if (isFirebaseConfigured() && firebaseAuth && firestoreDb && navigator.onLine) {
      try {
        const userCredential = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
        const uid = userCredential.user.uid;

        // Ambil data user dari Firestore
        const userDoc = await getDoc(doc(firestoreDb, 'users', uid));
        if (userDoc.exists()) {
          const userData = userDoc.data() as User;
          await db.users.put(userData);
          localStorage.setItem(`pwd_${cleanEmail}`, await hashPasswordForStorage(password));
          this.setCurrentUser(userData);
          return userData;
        }
      } catch (err: any) {
        // Jika error jaringan dan user ada di lokal, fallback ke lokal
        if (err.code !== 'auth/network-request-failed') {
          console.error('Firebase Login Error:', err);
          throw new Error(translateAuthError(err));
        }
      }
    }

    // 2. Fallback / Mode Offline via IndexedDB
    const localUser = await db.users.where('email').equals(cleanEmail).first();
    if (!localUser) {
      throw new Error('Akun tidak ditemukan. Pastikan Anda telah mendaftar terlebih dahulu.');
    }

    // Revisi UAT M-2: login lokal WAJIB memverifikasi sandi. Bila entri sandi
    // tidak ada atau tidak cocok, login gagal — tidak ada lagi jalur bypass.
    const savedPwd = localStorage.getItem(`pwd_${cleanEmail}`);
    if (!savedPwd) {
      throw new Error('Data kata sandi lokal tidak ditemukan. Silakan masuk saat online, atau daftar ulang di perangkat ini.');
    }
    const check = await checkStoredPassword(savedPwd, password);
    if (check === 'mismatch') {
      throw new Error('Kata sandi yang Anda masukkan salah.');
    }
    if (check === 'legacy-match') {
      // Migrasikan entri Base64 lama ke format hash baru.
      localStorage.setItem(`pwd_${cleanEmail}`, await hashPasswordForStorage(password));
    }

    this.setCurrentUser(localUser);
    return localUser;
  },

  async validateSessionWithCloud(): Promise<User | null> {
    const currentUser = this.getCurrentUser();
    if (!currentUser) return null;

    if (
      isFirebaseConfigured() &&
      firestoreDb &&
      typeof navigator !== 'undefined' &&
      navigator.onLine
    ) {
      try {
        const userSnap = await getDoc(doc(firestoreDb, 'users', currentUser.uid));
        if (!userSnap.exists()) {
          // Akun sudah dihapus dari Firestore: bersihkan dari lokal & paksa logout
          await db.users.delete(currentUser.uid);
          localStorage.removeItem(`pwd_${currentUser.email.toLowerCase()}`);
          await this.logout();
          return null;
        }
        const cloudUser = { ...userSnap.data(), uid: userSnap.id } as User;
        await db.users.put(cloudUser);
        this.setCurrentUser(cloudUser);
        return cloudUser;
      } catch (err) {
        // Jika gagal membaca karena jaringan/izin sementara, pertahankan sesi lokal
        console.warn('Validasi sesi ke Firestore dilewati:', err);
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
    this.setCurrentUser(null);
  },
};
