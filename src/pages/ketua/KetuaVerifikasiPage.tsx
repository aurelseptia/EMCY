import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  userAdminService,
  getEffectiveVerificationStatus,
} from '../../services/userAdminService';
import type { User, UserRole } from '../../types';
import {
  UserCheck,
  UserX,
  Clock,
  ShieldCheck,
  Search,
  CheckCircle2,
  XCircle,
  Ban,
  RotateCcw,
  Trash2,
  Loader2,
  Users,
} from 'lucide-react';

type FilterTab = 'pending' | 'approved' | 'rejected' | 'all';

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'ob', label: 'Petugas Lapangan (OB)' },
  { value: 'pj_sarpras', label: 'PJ Sarpras' },
  { value: 'ketua_sarpras', label: 'Kepala Sarpras (Admin)' },
];

function formatDateTime(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const KetuaVerifikasiPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<Record<string, UserRole>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<User | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    const unsubscribe = userAdminService.subscribeUsers(
      list => {
        setUsers(list);
        setLoading(false);
      },
      err => {
        toastError(err.message || 'Gagal memuat daftar pengguna.');
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const u of users) {
      const status = getEffectiveVerificationStatus(u);
      if (status === 'pending') pending++;
      else if (status === 'rejected' || u.disabled) rejected++;
      else approved++;
    }
    return { pending, approved, rejected, all: users.length };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter(u => {
      const status = getEffectiveVerificationStatus(u);
      if (activeTab === 'pending' && status !== 'pending') return false;
      if (activeTab === 'approved' && (status !== 'approved' || u.disabled)) return false;
      if (activeTab === 'rejected' && status !== 'rejected' && !u.disabled) return false;
      if (!q) return true;
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    });
  }, [users, activeTab, searchQuery]);

  const getRoleForUser = (u: User): UserRole => selectedRoles[u.uid] || u.role || 'ob';

  const handleApprove = async (target: User) => {
    if (!currentUser) return;
    setBusyUid(target.uid);
    try {
      const assignedRole = getRoleForUser(target);
      await userAdminService.approveUser(target.uid, {
        role: assignedRole,
        verifiedBy: currentUser.uid,
      });
      toastSuccess(`Akun ${target.name} berhasil diverifikasi dan diaktifkan.`);
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyetujui akun.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!currentUser || !rejectTarget) return;
    setBusyUid(rejectTarget.uid);
    try {
      await userAdminService.rejectUser(rejectTarget.uid, {
        verifiedBy: currentUser.uid,
        reason: rejectReason,
      });
      toastSuccess(`Pendaftaran ${rejectTarget.name} ditolak.`);
      setRejectTarget(null);
      setRejectReason('');
    } catch (err: any) {
      toastError(err?.message || 'Gagal menolak pendaftaran.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRoleChange = async (target: User, newRole: UserRole) => {
    setSelectedRoles(prev => ({ ...prev, [target.uid]: newRole }));
    const status = getEffectiveVerificationStatus(target);
    if (status !== 'approved') return;

    setBusyUid(target.uid);
    try {
      await userAdminService.updateUserRole(target.uid, newRole);
      toastSuccess(`Role ${target.name} diperbarui.`);
    } catch (err: any) {
      toastError(err?.message || 'Gagal memperbarui role.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleDisabled = async (target: User) => {
    setBusyUid(target.uid);
    try {
      const nextDisabled = !target.disabled;
      await userAdminService.setUserDisabled(target.uid, nextDisabled);
      toastSuccess(
        nextDisabled
          ? `Akun ${target.name} dinonaktifkan.`
          : `Akun ${target.name} diaktifkan kembali.`
      );
    } catch (err: any) {
      toastError(err?.message || 'Gagal mengubah status akun.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteRecord = async (target: User) => {
    if (!window.confirm(`Hapus data akun "${target.name}" (${target.email}) dari daftar petugas?`)) {
      return;
    }
    setBusyUid(target.uid);
    try {
      await userAdminService.deleteUserRecord(target.uid);
      toastSuccess(`Data akun ${target.name} dihapus.`);
    } catch (err: any) {
      toastError(err?.message || 'Gagal menghapus data akun.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-purple-900 to-slate-900 rounded-3xl p-6 text-white shadow-xl">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-800/80 text-purple-200 text-xs font-semibold mb-2">
          <ShieldCheck size={14} />
          <span>Admin Verifikasi Akun</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-black tracking-tight">
          Verifikasi & Kelola Akun Petugas
        </h1>
        <p className="text-xs sm:text-sm text-purple-200/90 mt-1">
          Tinjau pendaftaran akun baru, tetapkan role petugas kampus, atau nonaktifkan akun yang tidak lagi bertugas.
        </p>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-3 gap-3">
        <button
          onClick={() => setActiveTab('pending')}
          className={`p-3.5 rounded-2xl border text-left transition ${
            activeTab === 'pending'
              ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400'
              : 'bg-white border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center gap-1.5 text-amber-700 text-xs font-bold">
            <Clock size={15} />
            <span>Menunggu</span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{counts.pending}</div>
        </button>

        <button
          onClick={() => setActiveTab('approved')}
          className={`p-3.5 rounded-2xl border text-left transition ${
            activeTab === 'approved'
              ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400'
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
            <UserCheck size={15} />
            <span>Aktif</span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{counts.approved}</div>
        </button>

        <button
          onClick={() => setActiveTab('rejected')}
          className={`p-3.5 rounded-2xl border text-left transition ${
            activeTab === 'rejected'
              ? 'bg-rose-50 border-rose-400 ring-1 ring-rose-400'
              : 'bg-white border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center gap-1.5 text-rose-700 text-xs font-bold">
            <UserX size={15} />
            <span>Ditolak/Nonaktif</span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{counts.rejected}</div>
        </button>
      </div>

      {/* Filter & Pencarian */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Cari nama atau email pendaftar..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-purple-700"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              { key: 'pending', label: `Menunggu (${counts.pending})` },
              { key: 'approved', label: `Aktif (${counts.approved})` },
              { key: 'rejected', label: `Ditolak/Nonaktif (${counts.rejected})` },
              { key: 'all', label: `Semua (${counts.all})` },
            ] as { key: FilterTab; label: string }[]
          ).map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                activeTab === tab.key
                  ? 'bg-purple-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Pengguna */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 size={24} className="animate-spin text-purple-800" />
          <span className="text-sm font-medium">Memuat daftar akun...</span>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Users size={32} className="mx-auto text-slate-300" />
          <p className="text-sm font-bold text-slate-700">
            {activeTab === 'pending'
              ? 'Tidak ada pendaftaran yang menunggu verifikasi.'
              : 'Tidak ada akun pada kategori ini.'}
          </p>
          <p className="text-xs text-slate-500">
            Pendaftar baru akan muncul di sini secara otomatis setelah mengisi halaman registrasi.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredUsers.map(item => {
            const status = getEffectiveVerificationStatus(item);
            const isSelf = currentUser?.uid === item.uid;
            const isBusy = busyUid === item.uid;

            return (
              <div
                key={item.uid}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                        {item.name}
                      </h3>
                      {isSelf && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                          Akun Anda
                        </span>
                      )}
                      {status === 'pending' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          Menunggu Verifikasi
                        </span>
                      )}
                      {status === 'approved' && !item.disabled && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Terverifikasi & Aktif
                        </span>
                      )}
                      {status === 'rejected' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                          Ditolak
                        </span>
                      )}
                      {item.disabled && status !== 'rejected' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                          Dinonaktifkan
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 break-all">{item.email}</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Mendaftar: {formatDateTime(item.createdAt)}
                      {item.verifiedAt ? ` • Diverifikasi: ${formatDateTime(item.verifiedAt)}` : ''}
                    </p>
                    {item.rejectionReason && (
                      <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 mt-2">
                        Alasan penolakan: {item.rejectionReason}
                      </p>
                    )}
                  </div>

                  {/* Pilih Role */}
                  <div className="sm:w-56 shrink-0">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Role Petugas
                    </label>
                    <select
                      value={getRoleForUser(item)}
                      disabled={isSelf || isBusy}
                      onChange={e => handleRoleChange(item, e.target.value as UserRole)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-700 disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      {ROLE_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Aksi Admin */}
                {!isSelf && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    {status === 'pending' && (
                      <>
                        <button
                          onClick={() => handleApprove(item)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <CheckCircle2 size={14} />
                          )}
                          <span>Setujui & Aktifkan</span>
                        </button>
                        <button
                          onClick={() => {
                            setRejectTarget(item);
                            setRejectReason('');
                          }}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition disabled:opacity-50"
                        >
                          <XCircle size={14} />
                          <span>Tolak</span>
                        </button>
                      </>
                    )}

                    {status === 'approved' && (
                      <button
                        onClick={() => handleToggleDisabled(item)}
                        disabled={isBusy}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition disabled:opacity-50 ${
                          item.disabled
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                        }`}
                      >
                        {item.disabled ? <RotateCcw size={14} /> : <Ban size={14} />}
                        <span>{item.disabled ? 'Aktifkan Kembali' : 'Nonaktifkan'}</span>
                      </button>
                    )}

                    {status === 'rejected' && (
                      <button
                        onClick={() => handleApprove(item)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                      >
                        <CheckCircle2 size={14} />
                        <span>Setujui Ulang</span>
                      </button>
                    )}

                    <button
                      onClick={() => handleDeleteRecord(item)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-slate-500 hover:text-rose-700 hover:bg-rose-50 text-xs font-semibold transition ml-auto disabled:opacity-50"
                      title="Hapus data user dari Firestore"
                    >
                      <Trash2 size={14} />
                      <span>Hapus</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Alasan Penolakan */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Tolak Pendaftaran Akun</h3>
            <p className="text-xs text-slate-600">
              Tolak pendaftaran atas nama <strong>{rejectTarget.name}</strong> ({rejectTarget.email})?
              Pengguna ini tidak akan bisa masuk ke aplikasi EMCY.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alasan Penolakan (Opsional)
              </label>
              <input
                type="text"
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="Contoh: Bukan petugas sarpras kampus"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-rose-600"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setRejectTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmReject}
                disabled={busyUid === rejectTarget.uid}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition disabled:opacity-50"
              >
                Ya, Tolak Akun
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
