import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { ScheduleNotifications } from './ScheduleNotifications';
import {
  userAdminService,
  getEffectiveVerificationStatus,
} from '../../services/userAdminService';
import { LogOut, UserCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [pendingUserCount, setPendingUserCount] = useState(0);

  useEffect(() => {
    if (user?.role !== 'ketua_sarpras') {
      setPendingUserCount(0);
      return;
    }
    const unsub = userAdminService.subscribeUsers(list => {
      const count = list.filter(u => getEffectiveVerificationStatus(u) === 'pending').length;
      setPendingUserCount(count);
    });
    return () => unsub();
  }, [user?.role]);

  const roleBadge =
    user?.role === 'ketua_sarpras'
      ? { label: 'Kepala Sarpras', cls: 'bg-purple-500/20 text-purple-200 border-purple-400/30' }
      : user?.role === 'pj_sarpras'
        ? { label: 'PJ Sarpras', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/30' }
        : { label: 'Petugas Lapangan', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30' };

  const handleConfirmLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      <header className="bg-slate-900 border-b border-slate-800 text-white shadow-md pt-safe w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-black tracking-tight text-sm sm:text-base text-white shrink-0">
              EMCY
            </span>
            {user && (
              <>
                <span className="text-slate-600 hidden sm:inline">•</span>
                <span
                  className="min-w-0 truncate font-semibold text-xs sm:text-sm text-slate-200"
                  title={user.name}
                >
                  {user.name}
                </span>
                <span
                  className={`hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${roleBadge.cls}`}
                >
                  {roleBadge.label}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user?.role === 'ketua_sarpras' && (
              <button
                onClick={() => navigate('/ketua/verifikasi')}
                title="Verifikasi pendaftaran akun petugas"
                className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-purple-800/70 hover:bg-purple-700 text-purple-100 text-xs font-bold transition"
                aria-label="Verifikasi Akun"
              >
                <UserCheck size={16} />
                <span className="hidden sm:inline">Verifikasi</span>
                {pendingUserCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                    {pendingUserCount}
                  </span>
                )}
              </button>
            )}

            <ScheduleNotifications />

            {user && (
              <button
                onClick={() => setShowLogoutConfirm(true)}
                title="Keluar dari akun"
                className="p-2 rounded-lg bg-slate-800 hover:bg-rose-900/40 text-slate-300 hover:text-rose-300 transition"
                aria-label="Keluar"
              >
                <LogOut size={17} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl text-slate-900">
            <h3 className="text-base font-bold text-slate-900">Konfirmasi Keluar</h3>
            <p className="mt-2 text-sm text-slate-600">
              Apakah Anda yakin ingin keluar dari akun <strong>{user?.name}</strong>?
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmLogout}
                className="flex-1 py-2 rounded-xl bg-rose-600 text-sm font-semibold text-white hover:bg-rose-700 transition"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
