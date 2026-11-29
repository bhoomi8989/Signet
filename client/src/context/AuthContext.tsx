import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setAuthToken, setUnauthorizedHandler } from '../services/api.ts';
import { UserProfile } from '../types/index.ts';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: Record<string, unknown>) => Promise<{ user: UserProfile; message: string }>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function normalizeUser(raw: UserProfile & { _id?: string }): UserProfile {
  return {
    ...raw,
    id: raw.id || raw._id || '',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const logout = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(async (email: string, password: string): Promise<UserProfile> => {
    const res = await api.login(email, password);
    const normalized = normalizeUser(res.user);
    setAuthToken(res.token);
    setToken(res.token);
    setUser(normalized);
    return normalized;
  }, []);

  const register = useCallback(async (payload: Record<string, unknown>) => {
    const res = await api.register(payload);
    const normalized = normalizeUser(res.user);
    setAuthToken(res.token);
    setToken(res.token);
    setUser(normalized);
    return { user: normalized, message: res.message };
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    const res = await api.getMe();
    setUser(normalizeUser(res.user));
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
