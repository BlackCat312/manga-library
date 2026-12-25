import { useEffect, useState } from 'react';

import {
  apiRequest,
  clearStoredToken,
  getApiUrl,
  getStoredToken,
  initApi,
  setApiUrl,
  setStoredToken,
  firstError,
} from './api';

export default function useAuth() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [apiUrl, setApiUrlState] = useState(getApiUrl());

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      await initApi();
      if (!active) return;
      setApiUrlState(getApiUrl());

      const stored = await getStoredToken();
      if (!stored) {
        if (active) setLoading(false);
        return;
      }

      const response = await apiRequest('/api/me', { token: stored });
      if (!active) return;

      if (response.ok && response.data && response.data.user) {
        setToken(stored);
        setUser(response.data.user);
      } else if (response.status === 401) {
        await clearStoredToken();
      } else {
        setAuthError(firstError(response.errors, 'Сайт недоступен.'));
      }
      setLoading(false);
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  async function login(identifier, password) {
    setAuthError('');
    const response = await apiRequest('/api/login', {
      method: 'POST',
      body: { username: identifier, password },
      token: null,
    });
    if (!response.ok || !response.data || !response.data.token) {
      setAuthError(firstError(response.errors, 'Неверный логин или пароль.'));
      return false;
    }

    await setStoredToken(response.data.token);
    setToken(response.data.token);
    setUser(response.data.user);
    return true;
  }

  async function register(username, email, password) {
    setAuthError('');
    const response = await apiRequest('/api/register', {
      method: 'POST',
      body: { username, email, password },
      token: null,
    });
    if (!response.ok || !response.data || !response.data.token) {
      setAuthError(firstError(response.errors, 'Не удалось зарегистрироваться.'));
      return false;
    }

    await setStoredToken(response.data.token);
    setToken(response.data.token);
    setUser(response.data.user);
    return true;
  }

  async function logout() {
    await apiRequest('/api/logout', { method: 'POST' });
    await clearStoredToken();
    setToken(null);
    setUser(null);
    setAuthError('');
  }

  async function changeApiUrl(value) {
    const next = await setApiUrl(value);
    await clearStoredToken();
    setToken(null);
    setUser(null);
    setAuthError('');
    setApiUrlState(next);
    return next;
  }

  function clearAuthError() {
    setAuthError('');
  }

  return {
    user,
    token,
    loading,
    authError,
    apiUrl,
    login,
    register,
    logout,
    changeApiUrl,
    clearAuthError,
  };
}
