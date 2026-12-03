import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { ScheduleNotifications } from './ScheduleNotifications';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleConfirmLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="min-w-0 truncate font-bold text-sm sm:text-base" title={user?.name}>
            {user?.name}
          </div>

          <div className="flex items-center gap-2">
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
