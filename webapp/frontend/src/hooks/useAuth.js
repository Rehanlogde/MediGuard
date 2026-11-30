import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";
import {
  getToken,
  saveToken,
  clearSession,
  tokenExpiry,
  SESSION_EVENT,
  TOKEN_KEY,
} from "../services/session.js";

export function useAuth() {
  const [token, setToken] = useState(getToken);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ended = () => {
      setToken(null);
      setUser(null);
      setLoading(false);
      setError("");
    };
    const changed = (event) => {
      if (event.key === TOKEN_KEY || event.key === null) {
        setUser(null);
        setToken(getToken());
        setLoading(Boolean(getToken()));
      }
    };
    window.addEventListener(SESSION_EVENT, ended);
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener(SESSION_EVENT, ended);
      window.removeEventListener("storage", changed);
    };
  }, []);
  useEffect(() => {
    if (!token) return;
    const remaining = tokenExpiry(token) - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) {
      clearSession();
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(clearSession, Math.min(remaining, 2147483647));
    setLoading(true);
    setError("");
    api("/auth/me", { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted && getToken() === token) setUser(value);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [token, attempt]);
  const signIn = useCallback(async (credentials) => {
    const result = await api("/auth/login", {
      method: "POST",
      body: credentials,
    });
    saveToken(result.token);
    setUser(result.user);
    setToken(result.token);
  }, []);
  return {
    user,
    setUser,
    token,
    loading,
    error,
    signIn,
    signOut: clearSession,
    retry: () => setAttempt((value) => value + 1),
  };
}
