import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, getSessionToken, setSessionToken } from '../lib/api';

export interface BranchInfo {
  id: number;
  code: string;
  slug: string;
  name: string;
  nameBn: string;
  address: string;
  phone: string;
  email?: string | null;
  defaultVisitFee: string;
  serialPrefix: string;
  serialMin: number;
  serialMax: number;
  dailyAppointmentLimit: number;
  isActive: boolean;
}

export interface DbUserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  roleId: number;
  roleCode: string;
  roleName: string;
  branchId: number | null;
  branchName: string | null;
  permissions: string[];
  isActive: boolean;
}

export interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  firebaseUser: User | null;
  user: DbUserProfile | null;
  branches: BranchInfo[];
  selectedBranchId: string; // 'all' or numeric string
  setSelectedBranchId: (id: string) => void;
  authLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<void>;
  loginWithEmailPassword: (email: string, password: string) => Promise<boolean>;
  setupFirstAdmin: (fullName: string, email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  toast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue>({
  firebaseUser: null,
  user: null,
  branches: [],
  selectedBranchId: 'all',
  setSelectedBranchId: () => {},
  authLoading: true,
  authError: null,
  clearAuthError: () => {},
  loginWithGoogle: async () => {},
  loginWithEmailPassword: async () => false,
  setupFirstAdmin: async () => false,
  logout: async () => {},
  refreshProfile: async () => {},
  hasPermission: () => false,
  darkMode: false,
  toggleDarkMode: () => {},
  toast: () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [user, setUser] = useState<DbUserProfile | null>(null);
  const [branches, setBranches] = useState<BranchInfo[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (next) document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
      return next;
    });
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!getSessionToken() && !auth.currentUser) {
      setUser(null);
      setBranches([]);
      return;
    }
    try {
      setAuthError(null);
      const res = await apiRequest<{ user: DbUserProfile; accessibleBranches: BranchInfo[] }>('/api/auth/me');
      setUser(res.user);
      setBranches(res.accessibleBranches);
      if (res.user.roleCode !== 'SUPER_ADMIN' && res.user.branchId) {
        setSelectedBranchId(String(res.user.branchId));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load clinic profile.';
      setAuthError(msg);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        await refreshProfile();
      } else if (!getSessionToken()) {
        setUser(null);
        setBranches([]);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, [refreshProfile]);

  const loginWithEmailPassword = async (email: string, password: string): Promise<boolean> => {
    try {
      setAuthError(null);
      const res = await apiRequest<{ token: string }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        requireAuth: false,
      });
      setSessionToken(res.token);
      await refreshProfile();
      toast('Signed in to ClinicOS ERP.', 'success');
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(msg);
      return false;
    }
  };

  const setupFirstAdmin = async (fullName: string, email: string, password: string): Promise<boolean> => {
    try {
      setAuthError(null);
      const res = await apiRequest<{ token: string }>('/api/auth/setup-admin', {
        method: 'POST',
        body: { fullName, email, password },
        requireAuth: false,
      });
      setSessionToken(res.token);
      await refreshProfile();
      toast('Super Admin account created and signed in.', 'success');
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Super Admin setup.';
      setAuthError(msg);
      return false;
    }
  };

  const loginWithGoogle = async () => {
    try {
      setAuthError(null);
      setSessionToken(null);
      await signInWithPopup(auth, googleAuthProvider);
      await refreshProfile();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      let msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        msg =
          'Google popup could not connect inside this mobile/preview browser. Please sign in directly using Email & Password above (works on all networks and devices).';
      } else if (code === 'auth/popup-blocked' || code === 'auth/popup-closed-by-user') {
        msg = 'Google sign-in popup was blocked or closed. Please use Email & Password sign-in above.';
      }
      setAuthError(msg);
      toast(msg, 'error');
    }
  };

  const logout = async () => {
    const token = getSessionToken();
    if (token) {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      } catch {
        // Ignore network errors during logout
      }
      setSessionToken(null);
    }
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // Ignore Firebase sign-out errors if offline
    }
    setUser(null);
    setBranches([]);
    setSelectedBranchId('all');
  };

  const hasPermission = useCallback(
    (perm: string) => {
      if (!user) return false;
      return user.roleCode === 'SUPER_ADMIN' || user.permissions.includes(perm);
    },
    [user]
  );

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        user,
        branches,
        selectedBranchId,
        setSelectedBranchId,
        authLoading,
        authError,
        clearAuthError,
        loginWithGoogle,
        loginWithEmailPassword,
        setupFirstAdmin,
        logout,
        refreshProfile,
        hasPermission,
        darkMode,
        toggleDarkMode,
        toast,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={`px-4 py-3 rounded-lg border text-sm font-medium shadow-md transition-opacity ${
              item.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/90 dark:border-red-800 dark:text-red-200'
                : item.type === 'info'
                ? 'bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/90 dark:border-sky-800 dark:text-sky-200'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/90 dark:border-emerald-800 dark:text-emerald-200'
            }`}
          >
            {item.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
