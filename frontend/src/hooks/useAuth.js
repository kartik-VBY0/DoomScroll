"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

import { apiRequest } from "@/lib/api";
import {
  clearAuthState,
  getAuthState,
  getServerAuthState,
  setAuthState,
  subscribeAuth,
} from "@/store/authStore";

const noopSubscribe = () => () => {};

export default function useAuth() {
  const auth = useSyncExternalStore(subscribeAuth, getAuthState, getServerAuthState);
  // false during SSR/hydration, true afterwards: avoids flashing logged-out UI.
  const isReady = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [isLoading, setIsLoading] = useState(false);

  const run = useCallback(async (path, body) => {
    setIsLoading(true);
    try {
      const result = await apiRequest(path, { method: "POST", body: JSON.stringify(body) });
      setAuthState(result);
      return result;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback((creds) => run("/api/auth/login", creds), [run]);
  const signup = useCallback((data) => run("/api/auth/signup", data), [run]);
  const exchangeGoogleCode = useCallback((code) => run("/api/auth/google/exchange", { code }), [run]);

  const fetchMe = useCallback(async () => {
    if (!getAuthState().token) return null;
    const result = await apiRequest("/api/auth/me");
    setAuthState({ user: result.user, token: getAuthState().token });
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    await apiRequest("/api/auth/logout", { method: "POST" }).catch(() => null);
    clearAuthState();
  }, []);

  return useMemo(
    () => ({
      user: auth.user,
      token: auth.token,
      isAuthenticated: Boolean(auth.token),
      isReady,
      isLoading,
      login,
      signup,
      fetchMe,
      logout,
      exchangeGoogleCode,
    }),
    [auth, isReady, isLoading, login, signup, fetchMe, logout, exchangeGoogleCode]
  );
}
