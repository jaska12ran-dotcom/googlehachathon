import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, supabaseConfigured, requireSupabase } from '../services/supabase';
import { setTokenProvider, setUnauthorizedHandler, api } from '../services/api';

const AuthContext = createContext(null);

const STORAGE_KEY = 'marketmate.session';

function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(session) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadSession);
  const [profile, setProfile] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [activeBusinessId, setActiveBusinessId] = useState(
    () => localStorage.getItem('marketmate.activeBusiness') || null
  );
  const [initializing, setInitializing] = useState(supabaseConfigured);
  const [backendStatus, setBackendStatus] = useState(null);

  const accessToken = session?.access_token || null;

  // Every API call carries the current access token.
  useEffect(() => {
    setTokenProvider(() => accessToken);
  }, [accessToken]);

  const refreshMe = useCallback(async () => {
    if (!accessToken) return null;
    try {
      const data = await api.get('/auth/me');
      setProfile(data.profile || null);
      setBusinesses(data.businesses || []);
      if ((!activeBusinessId || !data.businesses?.some((b) => b.id === activeBusinessId)) && data.businesses?.length) {
        setActiveBusinessId(data.businesses[0].id);
        localStorage.setItem('marketmate.activeBusiness', data.businesses[0].id);
      }
      return data;
    } catch (err) {
      if (err.status === 401) {
        setSession(null);
        saveSession(null);
      }
      return null;
    }
  }, [accessToken, activeBusinessId]);

  // Restore Supabase session on mount
  useEffect(() => {
    let alive = true;
    if (!supabaseConfigured) {
      setInitializing(false);
      return undefined;
    }
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      if (data?.session) {
        const mapped = {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: data.session.expires_at,
          user: data.session.user,
        };
        setSession(mapped);
        saveSession(mapped);
      }
      setInitializing(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      if (s) {
        const mapped = {
          access_token: s.access_token,
          refresh_token: s.refresh_token,
          expires_at: s.expires_at,
          user: s.user,
        };
        setSession(mapped);
        saveSession(mapped);
      } else {
        setSession(null);
        saveSession(null);
        setProfile(null);
        setBusinesses([]);
      }
    });
    return () => {
      alive = false;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  // Refresh profile whenever the token changes
  useEffect(() => {
    if (accessToken) refreshMe();
  }, [accessToken, refreshMe]);

  // Check backend + Gemini configuration once (with brief retry for server warmup)
  useEffect(() => {
    let alive = true;
    const checkHealth = async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const status = await api.health();
          if (alive) setBackendStatus(status);
          return;
        } catch {
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 1000));
          } else if (alive) {
            setBackendStatus(null);
          }
        }
      }
    };
    checkHealth();
    return () => {
      alive = false;
    };
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        /* ignore */
      }
    }
    setSession(null);
    saveSession(null);
    setProfile(null);
    setBusinesses([]);
  }, []);

  const register = useCallback(async ({ email, password, full_name }) => {
    const data = await api.post('/auth/register', { email, password, full_name });
    const mapped = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at,
      user: data.user,
    };
    setSession(mapped);
    saveSession(mapped);
    return data;
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const data = await api.post('/auth/login', { email, password });
    const mapped = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at,
      user: data.user,
    };
    setSession(mapped);
    saveSession(mapped);
    return data;
  }, []);

  const selectBusiness = useCallback((id) => {
    setActiveBusinessId(id);
    localStorage.setItem('marketmate.activeBusiness', id);
  }, []);

  // Auto-refresh before token expiry
  useEffect(() => {
    if (!session?.expires_at || !supabase) return undefined;
    const ms = session.expires_at * 1000 - Date.now() - 60_000;
    if (ms <= 0) return undefined;
    const t = setTimeout(async () => {
      try {
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data?.session) {
          const mapped = {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
            expires_at: data.session.expires_at,
            user: data.session.user,
          };
          setSession(mapped);
          saveSession(mapped);
        }
      } catch {
        /* handled by 401 interceptor */
      }
    }, ms);
    return () => clearTimeout(t);
  }, [session]);

  // 401 handler
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (session) signOut();
    });
    return () => setUnauthorizedHandler(() => {});
  }, [session, signOut]);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === activeBusinessId) || businesses[0] || null,
    [businesses, activeBusinessId]
  );

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      accessToken,
      profile,
      businesses,
      activeBusiness,
      activeBusinessId: activeBusiness?.id || null,
      selectingBusiness: !activeBusinessId && businesses.length > 0,
      initializing,
      backendStatus,
      supabaseConfigured,
      isAuthenticated: Boolean(session),
      register,
      login,
      signOut,
      refreshMe,
      selectBusiness,
      setActiveBusinesss: selectBusiness,
      setProfile,
      setBusinesses,
    }),
    [
      session, accessToken, profile, businesses, activeBusiness, activeBusinessId,
      initializing, backendStatus, register, login, signOut, refreshMe, selectBusiness,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export default AuthContext;
