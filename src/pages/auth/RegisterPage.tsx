import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { User, UserRole } from '../../types';
import { ShieldCheck, UserCheck, Clock, Eye, EyeOff, Loader2, ArrowLeft } from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { error: toastError, success: toastSuccess } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role] = useState<UserRole>('ob');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedUser, setSubmittedUser] = useState<User | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!name.trim()) {
      setErrorMessage('Nama lengkap tidak boleh kosong.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setErrorMessage('Format email tidak valid.');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Kata sandi minimal harus 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setIsLoading(true);
    try {
      const pendingUser = await register({
        name,
        email,
        password,
        confirmPassword,
        role,
      });
      setSubmittedUser(pendingUser);
      toastSuccess('Pendaftaran terkirim! Menunggu verifikasi dari Admin (Kepala Sarpras).');
    } catch (err: any) {
      const msg = err?.message || 'Gagal melakukan pendaftaran. Silakan coba lagi.';
      setErrorMessage(msg);
      toastError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  if (submittedUser) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-8 px-6 sm:px-8 shadow-xl rounded-2xl border border-slate-200 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Clock size={30} />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Menunggu Verifikasi Admin
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Pendaftaran akun untuk <strong className="text-slate-900">{submittedUser.name}</strong>{' '}
              (<span className="font-mono text-xs">{submittedUser.email}</span>) telah diterima.
            </p>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 text-left leading-relaxed">
              Demi keamanan kampus, akun baru tidak dapat langsung mengakses data EMCY sebelum
              diverifikasi dan disetujui oleh <strong>Admin (Kepala Sarpras)</strong>. Silakan
              hubungi Admin bila memerlukan percepatan persetujuan.
            </div>
            <div className="pt-2">
              <Link
                to="/login"
                className="w-full inline-flex justify-center items-center gap-2 py-3 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-blue-900 hover:bg-blue-800 transition"
              >
                <ArrowLeft size={16} />
                <span>Kembali ke Halaman Masuk</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-900 text-white flex items-center justify-center shadow-lg shadow-blue-900/20">
            <ShieldCheck size={34} className="stroke-[2.3]" />
          </div>
        </div>
        <h1 className="mt-4 text-center text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
          EMCY
        </h1>
        <p className="mt-1 text-center text-xs sm:text-sm text-slate-600">
          Aplikasi Monitoring & Maintenance Sarana Prasarana Kampus
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-6 px-5 sm:px-8 shadow-xl rounded-2xl border border-slate-200">
          <div className="mb-5 pb-3 border-b border-slate-100">
            <h2 className="text-lg font-bold text-slate-900">Registrasi Akun Petugas</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Akun baru memerlukan verifikasi dan persetujuan Admin (Kepala Sarpras) sebelum bisa masuk.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Contoh : Budi Santoso"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-800 focus:border-transparent transition"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
                Alamat Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="nama@mahardika.ac.id"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-800 focus:border-transparent transition"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
                Kata Sandi <span className="text-xs font-normal text-slate-500">(minimal 8 karakter)</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-800 focus:border-transparent pr-10 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
                Konfirmasi Kata Sandi
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-800 focus:border-transparent transition"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-2">
                Proses Verifikasi Akun
              </label>
              <div className="flex items-start p-3 rounded-xl border bg-amber-50/80 border-amber-300">
                <div className="ml-1">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-amber-950">
                    <UserCheck size={16} className="text-amber-700" />
                    <span>Verifikasi Wajib oleh Admin Kampus</span>
                  </div>
                  <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">
                    Setelah mendaftar, status akun Anda adalah <strong>Menunggu Verifikasi</strong>.
                    Admin (Kepala Sarpras) akan memeriksa identitas Anda, menentukan role
                    (OB / PJ Sarpras / Kepala Sarpras), lalu menyetujui akses masuk.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center items-center py-3 px-4 border border-transparent rounded-xl shadow-md text-sm font-bold text-white bg-blue-900 hover:bg-blue-800 focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-blue-900 disabled:opacity-50 transition active:scale-[0.98]"
              >
                {isLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin mr-2" />
                    <span>Mengirim Pendaftaran...</span>
                  </>
                ) : (
                  <span>Ajukan Pendaftaran</span>
                )}
              </button>
            </div>
          </form>

          <div className="mt-6 text-center text-xs sm:text-sm text-slate-600 border-t border-slate-100 pt-4">
            Sudah punya akun yang disetujui?{' '}
            <Link to="/login" className="font-bold text-blue-900 hover:underline">
              Masuk
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
