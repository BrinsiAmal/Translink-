import { createContext, useContext, useEffect, useState } from 'react';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export async function api(url, method = 'GET', body) {
  const isForm = body instanceof FormData;
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Erreur'), { errors: data.errors });
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = () => api('/api/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null));
  useEffect(() => { refresh().finally(() => setLoading(false)); }, []);

  const login = async (email, password) => setUser((await api('/api/auth/login', 'POST', { email, password })).user);
  const register = async (form) => setUser((await api('/api/auth/register', 'POST', form)).user);
  const logout = async () => { await api('/api/auth/logout', 'POST'); setUser(null); };

  return <AuthCtx.Provider value={{ user, loading, login, register, logout, refresh }}>{children}</AuthCtx.Provider>;
}
