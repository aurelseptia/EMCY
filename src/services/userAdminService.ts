import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from './firebase';
import type { User, UserRole, VerificationStatus } from '../types';

export function getEffectiveVerificationStatus(user: Pick<User, 'verificationStatus'>): VerificationStatus {
  return user.verificationStatus ?? 'approved';
}

function sortUsersForAdmin(users: User[]): User[] {
  const rank: Record<VerificationStatus, number> = {
    pending: 0,
    approved: 1,
    rejected: 2,
  };
  return [...users].sort((a, b) => {
    const ra = rank[getEffectiveVerificationStatus(a)];
    const rb = rank[getEffectiveVerificationStatus(b)];
    if (ra !== rb) return ra - rb;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

function assertCloudReady() {
  if (!isFirebaseConfigured() || !firestoreDb) {
    throw new Error('Firebase Firestore belum terkonfigurasi.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Manajemen verifikasi pengguna memerlukan koneksi internet.');
  }
  return firestoreDb;
}

export const userAdminService = {
  async getAllUsers(): Promise<User[]> {
    const db = assertCloudReady();
    const snap = await getDocs(collection(db, 'users'));
    const list: User[] = snap.docs.map(d => ({
      ...(d.data() as User),
      uid: d.id,
    }));
    return sortUsersForAdmin(list);
  },

  subscribeUsers(
    onData: (users: User[]) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!isFirebaseConfigured() || !firestoreDb) {
      onData([]);
      return () => {};
    }
    return onSnapshot(
      collection(firestoreDb, 'users'),
      snap => {
        const list: User[] = snap.docs.map(d => ({
          ...(d.data() as User),
          uid: d.id,
        }));
        onData(sortUsersForAdmin(list));
      },
      err => {
        console.error('Gagal memantau daftar pengguna:', err);
        onError?.(err);
      }
    );
  },

  async approveUser(
    uid: string,
    options: { role: UserRole; verifiedBy: string }
  ): Promise<void> {
    const db = assertCloudReady();
    await updateDoc(doc(db, 'users', uid), {
      role: options.role,
      verificationStatus: 'approved',
      disabled: false,
      verifiedBy: options.verifiedBy,
      verifiedAt: new Date().toISOString(),
      rejectionReason: '',
    });
  },

  async rejectUser(
    uid: string,
    options: { verifiedBy: string; reason?: string }
  ): Promise<void> {
    const db = assertCloudReady();
    await updateDoc(doc(db, 'users', uid), {
      verificationStatus: 'rejected',
      disabled: true,
      verifiedBy: options.verifiedBy,
      verifiedAt: new Date().toISOString(),
      rejectionReason: (options.reason || '').trim(),
    });
  },

  async updateUserRole(uid: string, role: UserRole): Promise<void> {
    const db = assertCloudReady();
    await updateDoc(doc(db, 'users', uid), { role });
  },

  async setUserDisabled(uid: string, disabled: boolean): Promise<void> {
    const db = assertCloudReady();
    await updateDoc(doc(db, 'users', uid), { disabled });
  },

  async deleteUserRecord(uid: string): Promise<void> {
    const db = assertCloudReady();
    await deleteDoc(doc(db, 'users', uid));
  },
};
