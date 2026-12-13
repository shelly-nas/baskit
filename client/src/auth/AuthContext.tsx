import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { unsubscribeHere } from "../lib/push";
import { api, ApiError, setToken, setUnauthorizedHandler } from "../lib/api";
import { useNavigate } from "react-router-dom";
import * as storage from "../lib/storage";

export type User = {
  id: string;
  email: string;
  display_name: string;
  role: "user" | "admin";
  /** Saw or skipped the walkthrough (components/Tour.tsx); false for a new account. */
  tour_done?: boolean;
};

const TOKEN_KEY = "baskit.auth.token";
/** The user as the server last sent it, so the app can start without a connection. */
const USER_KEY = "baskit.auth.user";

type AuthState = {
  /** undefined while a stored sign-in is being checked. */
  user: User | null | undefined;
  signIn(email: string, password: string): Promise<void>;
  register(name: string, email: string, password: string): Promise<void>;
  signOut(): void;
  updateProfile(changes: {
    displayName?: string;
    currentPassword?: string;
    newPassword?: string;
    tourDone?: boolean;
  }): Promise<void>;
  deleteAccount(password: string): Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth needs an AuthProvider");
  return auth;
}

function keptUser(): User | null {
  const raw = storage.read(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  const keep = useCallback((next: User) => {
    storage.write(USER_KEY, JSON.stringify(next));
    setUser(next);
  }, []);

  const navigate = useNavigate();

  // The next sign-in starts on the offers, wherever this one ended.
  const signOut = useCallback(() => {
    storage.remove(TOKEN_KEY);
    storage.remove(USER_KEY);
    // The lists kept on this device belong to this account.
    storage.removeWhere((key) => key.startsWith("baskit.lists.copy.") || key.startsWith("baskit.lists.outbox."));
    // So is this device's subscription to notifications.
    void unsubscribeHere().catch(() => undefined);
    setToken(null);
    setUser(null);
    navigate("/", { replace: true });
  }, [navigate]);

  // Restore a stored sign-in. Without a connection the user kept on the
  // device is used; the server checks the token on the next request.
  useEffect(() => {
    setUnauthorizedHandler(signOut);
    const token = storage.read(TOKEN_KEY);
    if (!token) {
      setUser(null);
      return;
    }
    setToken(token);
    api<User>("GET", "auth/me")
      .then(keep)
      .catch((error: ApiError) => {
        if (error.isOffline) setUser(keptUser());
        else signOut();
      });
    return () => setUnauthorizedHandler(null);
  }, [keep, signOut]);

  const authenticate = useCallback(
    async (path: string, body: Record<string, string>) => {
      const result = await api<{ token: string; user: User }>("POST", path, body);
      storage.write(TOKEN_KEY, result.token);
      setToken(result.token);
      keep(result.user);
    },
    [keep],
  );

  const value = useMemo<AuthState>(
    () => ({
      user,
      signIn: (email, password) => authenticate("auth/login", { email, password }),
      register: (name, email, password) => authenticate("auth/register", { displayName: name, email, password }),
      signOut,
      updateProfile: async (changes) => keep(await api<User>("PATCH", "auth/me", changes)),
      deleteAccount: async (password) => {
        await api("DELETE", "auth/me", { password });
        signOut();
      },
    }),
    [user, authenticate, keep, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
