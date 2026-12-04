import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { apiRequest, clearStoredToken, getStoredToken, setStoredToken } from '../lib/api';
import { firebaseClientAuth } from '../lib/firebase';
import { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  permissions: string[];
  loading: boolean;
  dateRange: string;
  setDateRange: (range: string) => void;
  hasPermission: (perm: string) => boolean;
  loginWithCredentials: (email: string, password: string, remember: boolean) => Promise<void>;
  loginWithDemoAccount: (userId: string, remember?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('12m');

  const refreshSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setPermissions([]);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<{ user: UserProfile; permissions: string[] }>('/api/auth/me');
      setUser(data.user);
      setPermissions(data.permissions);
    } catch {
      clearStoredToken();
      setUser(null);
      setPermissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const hasPermission = useCallback(
    (perm: string) => {
      if (permissions.includes('*')) return true;
      return permissions.includes(perm);
    },
    [permissions]
  );

  const loginWithCredentials = useCallback(async (email: string, password: string, remember: boolean) => {
    // Attempt Firebase Auth first if configured; fallback/sync with FinNova backend
    if (firebaseClientAuth) {
      try {
        const cred = await signInWithEmailAndPassword(firebaseClientAuth, email, password);
        const idToken = await cred.user.getIdToken();
        setStoredToken(idToken, remember);
        const me = await apiRequest<{ user: UserProfile; permissions: string[] }>('/api/auth/me');
        setUser(me.user);
        setPermissions(me.permissions);
        return;
      } catch {
        // Proceed to backend authentication
      }
    }

    const res = await apiRequest<{ token: string; user: UserProfile; permissions: string[] }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.token, remember);
    setUser(res.user);
    setPermissions(res.permissions);
  }, []);

  const loginWithDemoAccount = useCallback(async (userId: string, remember = true) => {
    const res = await apiRequest<{ token: string; user: UserProfile; permissions: string[] }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    setStoredToken(res.token, remember);
    setUser(res.user);
    setPermissions(res.permissions);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore errors during logout
    }
    if (firebaseClientAuth) {
      try {
        await signOut(firebaseClientAuth);
      } catch {
        // ignore
      }
    }
    clearStoredToken();
    setUser(null);
    setPermissions([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        loading,
        dateRange,
        setDateRange,
        hasPermission,
        loginWithCredentials,
        loginWithDemoAccount,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
