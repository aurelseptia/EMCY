import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import {
  Home,
  ClipboardCheck,
  Box,
  History,
  User,
  LayoutDashboard,
  CheckSquare,
  AlertTriangle,
  Wrench,
  FileText,
  Activity,
} from 'lucide-react';

export const BottomNav: React.FC = () => {
  const { user } = useAuth();

  if (!user) return null;

  // Navigasi untuk OB
  const obNavItems = [
    { to: '/ob', label: 'Beranda', icon: Home, end: true },
    { to: '/ob/pemeriksaan', label: 'Pemeriksaan', icon: ClipboardCheck },
    { to: '/ob/sarana', label: 'Sarana', icon: Box },
    { to: '/ob/riwayat', label: 'Riwayat', icon: History },
    { to: '/ob/profil', label: 'Profil', icon: User },
  ];

  // Navigasi untuk PJ Sarpras
  const pjNavItems = [
    { to: '/pj', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/pj/ceklis', label: 'Hasil Ceklis', icon: CheckSquare },
    { to: '/pj/kerusakan', label: 'Kerusakan', icon: AlertTriangle },
    { to: '/pj/tindak-lanjut', label: 'Tindak Lanjut', icon: Wrench },
    { to: '/pj/profil', label: 'Profil', icon: User },
  ];

  // Navigasi untuk Ketua Sarpras
  const ketuaNavItems = [
    { to: '/ketua', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/ketua/sarana', label: 'Sarana', icon: Box },
    { to: '/ketua/laporan', label: 'Laporan', icon: FileText },
    { to: '/ketua/perbaikan', label: 'Perbaikan', icon: Activity },
    { to: '/ketua/profil', label: 'Profil', icon: User },
  ];

  let items = obNavItems;
  let activeTextClass = 'text-blue-900';
  let activeBgClass = 'bg-blue-100 text-blue-900';
  if (user.role === 'pj_sarpras') {
    items = pjNavItems;
    activeTextClass = 'text-amber-800';
    activeBgClass = 'bg-amber-100 text-amber-800';
  } else if (user.role === 'ketua_sarpras') {
    items = ketuaNavItems;
    activeTextClass = 'text-purple-900';
    activeBgClass = 'bg-purple-100 text-purple-900';
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] pb-safe">
      <div
        className="max-w-3xl mx-auto px-1 sm:px-4 grid h-16"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(item => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 select-none transition-colors py-1 min-w-0 ${
                  isActive
                    ? `${activeTextClass} font-bold`
                    : 'text-slate-500 hover:text-slate-800 font-medium'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={`px-2.5 py-1 rounded-xl transition-colors ${
                      isActive ? activeBgClass : ''
                    }`}
                  >
                    <Icon size={19} className={isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'} />
                  </div>
                  <span className="text-[10px] sm:text-xs leading-tight truncate w-full px-0.5 text-center">
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
