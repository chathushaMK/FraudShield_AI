import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useLocalStorage } from '@shared/hooks/useLocalStorage';
import { api } from '@shared/services';
import { AUTH_TOKEN_KEY } from '@shared/services/config';
import type { AuthUser, LoginRequest, UserRole } from '@shared/types/rbac';

export function getHomePathForRole(role: UserRole): string {
  return role === 'admin' ? '/admin/dashboard' : '/analyst/dashboard';
}

interface AuthContextValue {
  user: AuthUser | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  login: (credentials: LoginRequest) => Promise<AuthUser>;
  logout: () => Promise<void>;
  updateCurrentUser: (patch: Partial<Pick<AuthUser, 'name' | 'title' | 'department'>>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const makeInitials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'U';

/**
 * RBAC Authentication Context.
 * Uses mockApi.login during frontend development and switches transparently
 * to FastAPI OAuth2 / JWT when VITE_USE_MOCK_API=false.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useLocalStorage<AuthUser | null>('fraudshield.auth.user', null);

  const login = useCallback(
    async (credentials: LoginRequest): Promise<AuthUser> => {
      const response = await api.login(credentials);
      localStorage.setItem(AUTH_TOKEN_KEY, response.accessToken);
      setUser(response.user);
      return response.user;
    },
    [setUser],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      setUser(null);
    }
  }, [setUser]);

  const updateCurrentUser = useCallback(
    (patch: Partial<Pick<AuthUser, 'name' | 'title' | 'department'>>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const name = patch.name ?? prev.name;
        return { ...prev, ...patch, avatarInitials: makeInitials(name) };
      });
    },
    [setUser],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      role: user?.role ?? null,
      isAuthenticated: Boolean(user),
      login,
      logout,
      updateCurrentUser,
    }),
    [user, login, logout, updateCurrentUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
