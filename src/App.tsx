import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { seedInitialData } from './lib/db';
import { RoleRoute, PublicAuthRoute } from './layouts/RoleRoute';
import { AppLayout } from './layouts/AppLayout';

// Auth Pages
const RegisterPage = lazy(() =>
  import('./pages/auth/RegisterPage').then(module => ({ default: module.RegisterPage }))
);
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then(module => ({ default: module.LoginPage }))
);

// OB Pages
const OBHomePage = lazy(() =>
  import('./pages/ob/OBHomePage').then(module => ({ default: module.OBHomePage }))
);
const OBPemeriksaanPage = lazy(() =>
  import('./pages/ob/OBPemeriksaanPage').then(module => ({ default: module.OBPemeriksaanPage }))
);
const OBChecklistPage = lazy(() =>
  import('./pages/ob/OBChecklistPage').then(module => ({ default: module.OBChecklistPage }))
);
const OBSaranaPage = lazy(() =>
  import('./pages/ob/OBSaranaPage').then(module => ({ default: module.OBSaranaPage }))
);
const OBRiwayatPage = lazy(() =>
  import('./pages/ob/OBRiwayatPage').then(module => ({ default: module.OBRiwayatPage }))
);
const OBProfilPage = lazy(() =>
  import('./pages/ob/OBProfilPage').then(module => ({ default: module.OBProfilPage }))
);

// PJ Sarpras Pages
const PJDashboardPage = lazy(() =>
  import('./pages/pj/PJDashboardPage').then(module => ({ default: module.PJDashboardPage }))
);
const PJSaranaPage = lazy(() =>
  import('./pages/pj/PJSaranaPage').then(module => ({ default: module.PJSaranaPage }))
);
const PJTemplatePage = lazy(() =>
  import('./pages/pj/PJTemplatePage').then(module => ({ default: module.PJTemplatePage }))
);
const PJJadwalPage = lazy(() =>
  import('./pages/pj/PJJadwalPage').then(module => ({ default: module.PJJadwalPage }))
);
const PJCeklisPage = lazy(() =>
  import('./pages/pj/PJCeklisPage').then(module => ({ default: module.PJCeklisPage }))
);
const PJKerusakanPage = lazy(() =>
  import('./pages/pj/PJKerusakanPage').then(module => ({ default: module.PJKerusakanPage }))
);
const PJTindakLanjutPage = lazy(() =>
  import('./pages/pj/PJTindakLanjutPage').then(module => ({ default: module.PJTindakLanjutPage }))
);
const PJLaporanPage = lazy(() =>
  import('./pages/pj/PJLaporanPage').then(module => ({ default: module.PJLaporanPage }))
);
const PJRiwayatPage = lazy(() =>
  import('./pages/pj/PJRiwayatPage').then(module => ({ default: module.PJRiwayatPage }))
);
const PJProfilPage = lazy(() =>
  import('./pages/pj/PJProfilPage').then(module => ({ default: module.PJProfilPage }))
);

// Ketua Sarpras Pages
const KetuaDashboardPage = lazy(() =>
  import('./pages/ketua/KetuaDashboardPage').then(module => ({
    default: module.KetuaDashboardPage,
  }))
);
const KetuaSaranaPage = lazy(() =>
  import('./pages/ketua/KetuaSaranaPage').then(module => ({ default: module.KetuaSaranaPage }))
);
const KetuaTemplatePage = lazy(() =>
  import('./pages/ketua/KetuaTemplatePage').then(module => ({ default: module.KetuaTemplatePage }))
);
const KetuaJadwalPage = lazy(() =>
  import('./pages/ketua/KetuaJadwalPage').then(module => ({ default: module.KetuaJadwalPage }))
);
const KetuaRiwayatPage = lazy(() =>
  import('./pages/ketua/KetuaRiwayatPage').then(module => ({ default: module.KetuaRiwayatPage }))
);
const KetuaLaporanPage = lazy(() =>
  import('./pages/ketua/KetuaLaporanPage').then(module => ({ default: module.KetuaLaporanPage }))
);
const KetuaPerbaikanPage = lazy(() =>
  import('./pages/ketua/KetuaPerbaikanPage').then(module => ({
    default: module.KetuaPerbaikanPage,
  }))
);
const KetuaProfilPage = lazy(() =>
  import('./pages/ketua/KetuaProfilPage').then(module => ({ default: module.KetuaProfilPage }))
);
const KetuaVerifikasiPage = lazy(() =>
  import('./pages/ketua/KetuaVerifikasiPage').then(module => ({
    default: module.KetuaVerifikasiPage,
  }))
);

// Component for Root & Wildcard Redirection
const RootRedirect: React.FC = () => {
  const { user, loading, getDefaultRouteForRole } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-4 border-blue-900 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  // Pengguna baru / belum login langsung diarahkan ke halaman Login
  return <Navigate to="/login" replace />;
};

export default function App() {
  useEffect(() => {
    // Inisialisasi seed data IndexedDB saat aplikasi pertama kali dimuat
    seedInitialData().catch(err => console.error('Seeding error:', err));
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
              <div className="w-8 h-8 border-4 border-blue-900 border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <Routes>
            {/* Public Auth Routes: Register (menunggu verifikasi Admin) & Login */}
            <Route element={<PublicAuthRoute />}>
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/login" element={<LoginPage />} />
            </Route>

            {/* Root Redirect */}
            <Route path="/" element={<RootRedirect />} />

            {/* Role OB Protected Routes */}
            <Route element={<RoleRoute allowedRoles={['ob']} />}>
              <Route element={<AppLayout />}>
                <Route path="/ob" element={<OBHomePage />} />
                <Route path="/ob/pemeriksaan" element={<OBPemeriksaanPage />} />
                <Route path="/ob/ceklis/:assetId" element={<OBChecklistPage />} />
                <Route path="/ob/sarana" element={<OBSaranaPage />} />
                <Route path="/ob/riwayat" element={<OBRiwayatPage />} />
                <Route path="/ob/profil" element={<OBProfilPage />} />
              </Route>
            </Route>

            {/* Role PJ Sarpras Protected Routes */}
            <Route element={<RoleRoute allowedRoles={['pj_sarpras']} />}>
              <Route element={<AppLayout />}>
                <Route path="/pj" element={<PJDashboardPage />} />
                <Route path="/pj/sarana" element={<PJSaranaPage />} />
                <Route path="/pj/template" element={<PJTemplatePage />} />
                <Route path="/pj/jadwal" element={<PJJadwalPage />} />
                <Route path="/pj/ceklis" element={<PJCeklisPage />} />
                <Route path="/pj/kerusakan" element={<PJKerusakanPage />} />
                <Route path="/pj/tindak-lanjut" element={<PJTindakLanjutPage />} />
                <Route path="/pj/laporan" element={<PJLaporanPage />} />
                <Route path="/pj/riwayat" element={<PJRiwayatPage />} />
                <Route path="/pj/profil" element={<PJProfilPage />} />
              </Route>
            </Route>

            {/* Role Ketua Sarpras Protected Routes */}
            <Route element={<RoleRoute allowedRoles={['ketua_sarpras']} />}>
              <Route element={<AppLayout />}>
                <Route path="/ketua" element={<KetuaDashboardPage />} />
                <Route path="/ketua/sarana" element={<KetuaSaranaPage />} />
                <Route path="/ketua/template" element={<KetuaTemplatePage />} />
                <Route path="/ketua/jadwal" element={<KetuaJadwalPage />} />
                <Route path="/ketua/riwayat" element={<KetuaRiwayatPage />} />
                <Route path="/ketua/laporan" element={<KetuaLaporanPage />} />
                <Route path="/ketua/perbaikan" element={<KetuaPerbaikanPage />} />
                <Route
                  path="/ketua/persetujuan"
                  element={<Navigate to="/ketua/laporan" replace />}
                />
                <Route path="/ketua/verifikasi" element={<KetuaVerifikasiPage />} />
                <Route path="/ketua/profil" element={<KetuaProfilPage />} />
              </Route>
            </Route>

            {/* Wildcard: Redirect ke root */}
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
