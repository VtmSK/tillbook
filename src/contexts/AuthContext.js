import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AUTH_EVENT, getAuthStatus, login as apiLogin, logout as apiLogout, setToken, setupOwner } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, error: '', user: null, users: [], setupComplete: true });

  const refresh = useCallback(async () => {
    try {
      const status = await getAuthStatus();
      if (!status.authenticated) setToken(null);
      setState({
        loading: false,
        error: '',
        user: status.authenticated ? status.user : null,
        users: status.users || [],
        setupComplete: status.setupComplete,
      });
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false, error: error.message }));
    }
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(AUTH_EVENT, refresh);
    return () => window.removeEventListener(AUTH_EVENT, refresh);
  }, [refresh]);

  const value = useMemo(() => {
    const signIn = (session) => {
      setToken(session.token);
      setState((prev) => ({ ...prev, user: session.user, setupComplete: true }));
      return session;
    };
    return {
      ...state,
      isOwner: state.user?.role === 'owner',
      refresh,
      login: async (userId, password) => signIn(await apiLogin(userId, password)),
      setup: async (body) => signIn(await setupOwner(body)),
      logout: async () => {
        await apiLogout().catch(() => {});
        setToken(null);
        await refresh();
      },
    };
  }, [state, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
