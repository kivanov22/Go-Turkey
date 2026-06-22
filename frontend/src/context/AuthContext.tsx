import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { api, setToken, getToken } from '../api';

export type User = {
  user_id: string;
  email: string;
  name?: string;
  picture?: string | null;
  is_admin?: boolean;
} | null;

type Ctx = {
  user: User;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthCtx = createContext<Ctx>({} as any);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const tok = await getToken();
    if (!tok) { setUser(null); return; }
    try {
      const me = await api.me();
      setUser({ user_id: me.user_id, email: me.email, name: me.name, picture: me.picture, is_admin: me.is_admin });
    } catch {
      await setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      // On web, handle session_id in hash
      if (Platform.OS === 'web') {
        try {
          const hash = window.location.hash;
          const search = window.location.search;
          const m = (hash + search).match(/session_id=([^&]+)/);
          if (m) {
            try {
              const res = await api.googleSession(m[1]);
              await setToken(res.token);
              window.history.replaceState(null, '', window.location.pathname);
            } catch (e) {
              console.warn('google session exchange failed', e);
            }
          }
        } catch {}
      }
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    await setToken(res.token);
    await refresh();
  };
  const register = async (email: string, password: string, name: string) => {
    const res = await api.register(email, password, name);
    await setToken(res.token);
    await refresh();
  };
  const loginWithGoogle = async () => {
    const redirectUrl = Platform.OS === 'web'
      ? `${window.location.origin}/`
      : Linking.createURL('auth');
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    if (Platform.OS === 'web') {
      window.location.href = authUrl;
      return;
    }
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type !== 'success' || !result.url) return;
    const u = result.url;
    const m = u.match(/session_id=([^&]+)/);
    if (!m) return;
    const res = await api.googleSession(m[1]);
    await setToken(res.token);
    await refresh();
  };
  const logout = async () => {
    try { await api.logout(); } catch {}
    await setToken(null);
    setUser(null);
  };

  return (
    <AuthCtx.Provider value={{ user, loading, login, register, loginWithGoogle, logout, refresh }}>
      {children}
    </AuthCtx.Provider>
  );
}
