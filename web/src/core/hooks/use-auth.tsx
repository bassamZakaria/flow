import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { authApi, AuthUser } from '@/core/api/endpoints/auth.api';
import { ApiError } from '@/core/api/client';

const TOKEN_KEY = 'fp_token';
const USER_KEY = 'fp_user';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  loading: boolean;
  login: (idToken: string) => Promise<void>;
  loginAsDemoUser: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  token: null,
  user: null,
  loading: true,
  login: async () => {},
  loginAsDemoUser: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(!!token);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    authApi
      .me()
      .then((res) => setUser(res.user))
      .catch((err: unknown) => {
        // Only drop the session for a real auth failure. Transient errors
        // (429 throttle, 500, network blip) must not log the user out.
        if (err instanceof ApiError && err.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const storeSession = useCallback((res: { token: string; user: AuthUser }) => {
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setToken(res.token);
    setUser(res.user);
  }, []);

  const login = useCallback(
    async (idToken: string) => storeSession(await authApi.loginWithGoogle(idToken)),
    [storeSession],
  );

  const loginAsDemoUser = useCallback(
    async (email: string) => storeSession(await authApi.loginAsDemoUser(email)),
    [storeSession],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // best-effort: server logout is for audit only; never block the user
    }
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ token, user, loading, login, loginAsDemoUser, logout }),
    [token, user, loading, login, loginAsDemoUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function useAuthProviders() {
  return useQuery({ queryKey: ['auth-providers'], queryFn: authApi.providers, staleTime: Infinity });
}
