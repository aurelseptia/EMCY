import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  authService,
  type RegisterParams,
  type LoginParams,
  type UpdateProfileParams,
} from '../services/authService';
import { ensureFreshLocalState } from '../lib/db';
import type { User, UserRole } from '../types';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  register: (params: RegisterParams) => Promise<User>;
  login: (params: LoginParams) => Promise<User>;
  updateProfile: (params: UpdateProfileParams) => Promise<User>;
  logout: () => Promise<void>;
  getDefaultRouteForRole: (role: UserRole) => string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const initSession = async () => {
      // Pastikan cache/data lama di browser dibersihkan sekali untuk uji coba baru
      await ensureFreshLocalState();
      // Muat user lokal lalu validasi ke Firestore saat online agar akun terhapus otomatis keluar
      const validatedUser = await authService.validateSessionWithCloud();
      if (active) {
        setUser(validatedUser);
        setLoading(false);
      }
    };
    initSession();
    return () => {
      active = false;
    };
  }, []);

  const getDefaultRouteForRole = (role: UserRole): string => {
    switch (role) {
      case 'ob':
        return '/ob';
      case 'pj_sarpras':
        return '/pj';
      case 'ketua_sarpras':
        return '/ketua';
      default:
        return '/login';
    }
  };

  const register = async (params: RegisterParams): Promise<User> => {
    // Pendaftaran baru berstatus `pending` — jangan set user aktif sebelum diverifikasi Admin
    return authService.register(params);
  };

  const login = async (params: LoginParams): Promise<User> => {
    const loggedUser = await authService.login(params);
    setUser(loggedUser);
    return loggedUser;
  };

  const updateProfile = async (params: UpdateProfileParams): Promise<User> => {
    if (!user) {
      throw new Error('Pengguna belum login.');
    }
    const updated = await authService.updateProfile(user.uid, params);
    setUser(updated);
    return updated;
  };

  const logout = async (): Promise<void> => {
    await authService.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        register,
        login,
        updateProfile,
        logout,
        getDefaultRouteForRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
