import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ADMIN_PANEL_ROUTE,
  UserRole,
  type PatientProfileSummary,
  type PublicUser,
} from '@alada/shared';
import { apiClient, bindApiAuthCallbacks } from '../lib/api-client';
import { useAccessibility } from './AccessibilityContext';

export interface AuthSession {
  token: string;
  user: PublicUser;
  profile: PatientProfileSummary | null;
  adminPinVerified: boolean;
}

export interface LoginCredentials {
  identifier: string; // phone or email
  password: string;
}

export interface AdminLoginCredentials {
  email: string;
  password: string;
  pin: string;
}

interface AuthContextValue {
  session: AuthSession | null;
  user: PublicUser | null;
  profile: PatientProfileSummary | null;
  token: string | null;
  isAuthenticated: boolean;
  adminPinVerified: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<AuthSession>;
  adminLogin: (credentials: AdminLoginCredentials) => Promise<AuthSession>;
  verifyAdminPin: (pin: string) => Promise<void>;
  setSession: (next: AuthSession | null) => void;
  logout: () => void;
  hasRole: (...roles: UserRole[]) => boolean;
}

const SESSION_STORAGE_KEY = 'alada.v1.authSession';

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (typeof parsed?.token === 'string' && parsed?.user?.id && parsed?.user?.role) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function getHomeRouteForRole(role: UserRole): string {
  switch (role) {
    case UserRole.CITIZEN:
      return '/portal';
    case UserRole.DISPATCHER:
      return '/crm/dispatcher';
    case UserRole.DOCTOR:
      return '/crm/doctor';
    case UserRole.PHARMACIST:
      return '/crm/pharmacy';
    case UserRole.ADMIN:
      return ADMIN_PANEL_ROUTE;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { syncProfileAccessibility } = useAccessibility();
  const [session, setSessionState] = useState<AuthSession | null>(() => loadStoredSession());
  const [isLoading, setIsLoading] = useState(false);
  const tokenRef = useRef<string | null>(session?.token ?? null);

  tokenRef.current = session?.token ?? null;

  const persistSession = useCallback(
    (next: AuthSession | null) => {
      setSessionState(next);
      tokenRef.current = next?.token ?? null;
      syncProfileAccessibility(next?.profile ?? null);
      try {
        if (!next) {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
        } else {
          window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore storage write errors in restricted browsing modes
      }
    },
    [syncProfileAccessibility],
  );

  const logout = useCallback(() => {
    persistSession(null);
  }, [persistSession]);

  useEffect(() => {
    syncProfileAccessibility(session?.profile ?? null);
  }, [session?.profile, syncProfileAccessibility]);

  useEffect(() => {
    bindApiAuthCallbacks({
      getToken: () => tokenRef.current,
      onUnauthorized: () => persistSession(null),
    });
  }, [persistSession]);

  const login = useCallback(
    async (credentials: LoginCredentials): Promise<AuthSession> => {
      setIsLoading(true);
      try {
        const result = await apiClient.post<{
          token: string;
          user: PublicUser;
          profile?: PatientProfileSummary | null;
        }>('/auth/login', credentials);

        const nextSession: AuthSession = {
          token: result.token,
          user: result.user,
          profile: result.profile ?? null,
          adminPinVerified: false,
        };
        persistSession(nextSession);
        return nextSession;
      } finally {
        setIsLoading(false);
      }
    },
    [persistSession],
  );

  const adminLogin = useCallback(
    async (credentials: AdminLoginCredentials): Promise<AuthSession> => {
      setIsLoading(true);
      try {
        const result = await apiClient.post<{
          token: string;
          user: PublicUser;
          adminPinVerified: boolean;
        }>('/auth/admin-login', credentials);

        const nextSession: AuthSession = {
          token: result.token,
          user: result.user,
          profile: null,
          adminPinVerified: result.adminPinVerified,
        };
        persistSession(nextSession);
        return nextSession;
      } finally {
        setIsLoading(false);
      }
    },
    [persistSession],
  );

  const verifyAdminPin = useCallback(
    async (pin: string): Promise<void> => {
      if (!session) {
        throw new Error('Ulgama girmek zerur');
      }
      setIsLoading(true);
      try {
        const result = await apiClient.post<{ token: string; adminPinVerified: boolean }>(
          '/auth/admin/verify-pin',
          { pin },
        );
        persistSession({
          ...session,
          token: result.token,
          adminPinVerified: result.adminPinVerified,
        });
      } finally {
        setIsLoading(false);
      }
    },
    [session, persistSession],
  );

  const hasRole = useCallback(
    (...roles: UserRole[]) => Boolean(session?.user && roles.includes(session.user.role)),
    [session?.user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile: session?.profile ?? null,
      token: session?.token ?? null,
      isAuthenticated: Boolean(session?.token && session?.user),
      adminPinVerified: Boolean(session?.adminPinVerified),
      isLoading,
      login,
      adminLogin,
      verifyAdminPin,
      setSession: persistSession,
      logout,
      hasRole,
    }),
    [session, isLoading, login, adminLogin, verifyAdminPin, persistSession, logout, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
