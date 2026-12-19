import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiFetch, loadStoredSession, loginApi, logoutApi, storeSession } from "./api";
import type { AuthSession, User, UserRole } from "./types";

type AuthContextValue = {
  loading: boolean;
  session: AuthSession | null;
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function homeForRole(role: UserRole) {
  if (role === "STUDENT") return "/student/dashboard";
  if (role === "MAINTENANCE_WORKER") return "/worker/dashboard";
  if (role === "SYSTEM_ADMIN") return "/system/dashboard";
  return "/admin/dashboard";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());
  const [user, setUser] = useState<User | null>(() => loadStoredSession()?.user ?? null);
  const [loading, setLoading] = useState(Boolean(loadStoredSession()));

  useEffect(() => {
    const sync = () => {
      const next = loadStoredSession();
      setSession(next);
      setUser(next?.user ?? null);
    };
    window.addEventListener("dormfix-session-changed", sync);
    return () => window.removeEventListener("dormfix-session-changed", sync);
  }, []);

  useEffect(() => {
    if (!session) {
      setLoading(false);
      return;
    }
    let active = true;
    apiFetch<User>("/auth/me")
      .then((current) => {
        if (!active) return;
        setUser(current);
        setSession((previous) => (previous ? { ...previous, user: current } : previous));
      })
      .catch(() => {
        if (active) {
          storeSession(null);
          setUser(null);
          setSession(null);
        }
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      loading,
      session,
      user,
      login: async (email, password) => {
        const next = await loginApi(email, password);
        storeSession(next);
        setSession(next);
        setUser(next.user);
        return next.user;
      },
      logout: async () => {
        await logoutApi();
        setSession(null);
        setUser(null);
      },
    }),
    [loading, session, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
