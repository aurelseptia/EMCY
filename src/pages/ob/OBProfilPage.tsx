import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { syncService, type SyncStatusType } from '../../services/syncService';
import { db } from '../../lib/db';
import { PWAInstallButton } from '../../components/common/PWAInstallButton';
import {
  User,
  Mail,
  Phone,
  Shield,
  LogOut,
  Edit2,
  Save,
  X,
  Loader2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const OBProfilPage: React.FC = () => {
  const { user, updateProfile, logout } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();
  const navigate = useNavigate();

  const [, setSyncStatus] = useState<SyncStatusType>('Tersinkron');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [nameInput, setNameInput] = useState(user?.name || '');
  const [whatsappInput, setWhatsappInput] = useState(user?.whatsapp || '');
  const [emailInput, setEmailInput] = useState(user?.email || '');
  const [stats, setStats] = useState({
    inspectionsCount: 0,
    assetsCount: 0,
  });

  useEffect(() => {
    setNameInput(user?.name || '');
    setWhatsappInput(user?.whatsapp || '');
    setEmailInput(user?.email || '');
  }, [user]);

  useEffect(() => {
    loadStats();
    return syncService.subscribe(setSyncStatus);
  }, [user]);

  const loadStats = async () => {
    if (!user) return;
    const count = await db.inspections.where('obId').equals(user.uid).count();
    const assetsTotal = await db.assets.count();
    setStats({
      inspectionsCount: count,
      assetsCount: assetsTotal,
    });
  };

  const handleStartEdit = () => {
    setNameInput(user?.name || '');
    setWhatsappInput(user?.whatsapp || '');
    setEmailInput(user?.email || '');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setNameInput(user?.name || '');
    setWhatsappInput(user?.whatsapp || '');
    setEmailInput(user?.email || '');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateProfile({
        name: nameInput,
        whatsapp: whatsappInput,
        email: emailInput,
      });
      toastSuccess('Profil petugas berhasil diperbarui.');
      setIsEditing(false);
    } catch (err: any) {
      toastError(err?.message || 'Gagal memperbarui profil petugas.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-4 max-w-md mx-auto">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Profil Petugas
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Informasi Akun Petugas Lapangan Sarpras.
        </p>
      </div>

      {/* User Info Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-blue-900 text-white flex items-center justify-center font-bold text-xl shadow-md shrink-0">
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0">
              <h2 className="font-extrabold text-base sm:text-lg text-slate-900 truncate">
                {user?.name}
              </h2>
              <div className="mt-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <Shield size={11} />
                  Petugas Lapangan
                </span>
              </div>
            </div>
          </div>

          {!isEditing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 text-xs font-bold transition shrink-0"
            >
              <Edit2 size={13} />
              <span>Edit Profil</span>
            </button>
          )}
        </div>

        {/* Detail Kontak atau Form Edit */}
        {isEditing ? (
          <form onSubmit={handleSaveProfile} className="space-y-3 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  placeholder="Nama petugas lapangan"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nomor WhatsApp
              </label>
              <div className="relative">
                <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  value={whatsappInput}
                  onChange={e => setWhatsappInput(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={e => setEmailInput(e.target.value)}
                  placeholder="email@kampus.ac.id"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-900"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isSaving}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 transition disabled:opacity-50"
              >
                <X size={14} />
                <span>Batal</span>
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs font-bold transition disabled:opacity-50"
              >
                {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-2.5 pt-3 border-t border-slate-100 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5 text-slate-700">
              <User size={15} className="text-slate-400 shrink-0" />
              <span className="text-slate-500 w-20 shrink-0">Nama</span>
              <span className="font-semibold text-slate-900 truncate">{user?.name || '-'}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-700">
              <Phone size={15} className="text-slate-400 shrink-0" />
              <span className="text-slate-500 w-20 shrink-0">No. WA</span>
              <span className="font-semibold text-slate-900 truncate">
                {user?.whatsapp || <span className="text-slate-400 font-normal">Belum diisi</span>}
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-700">
              <Mail size={15} className="text-slate-400 shrink-0" />
              <span className="text-slate-500 w-20 shrink-0">Email</span>
              <span className="font-semibold text-slate-900 truncate">{user?.email || '-'}</span>
            </div>
          </div>
        )}

        {/* Stats Summary */}
        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
            <div className="text-xl font-black text-slate-900">{stats.inspectionsCount}</div>
            <div className="text-xs text-slate-500">Ceklis Dikerjakan</div>
          </div>
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
            <div className="text-xl font-black text-slate-900">{stats.assetsCount}</div>
            <div className="text-xs text-slate-500">Total Sarana Terdaftar</div>
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <PWAInstallButton />
      </div>

      {/* Logout Action */}
      <button
        onClick={handleLogout}
        className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-bold transition"
      >
        <LogOut size={16} />
        <span>Keluar dari Akun</span>
      </button>
    </div>
  );
};
