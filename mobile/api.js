import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_URL_KEY = 'practice:manga-shelf:api-url';
export const AUTH_TOKEN_KEY = 'practice:manga-shelf:token';
export const DEFAULT_API_URL = 'http://127.0.0.1:5000';

let currentApiUrl = process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL;
let initialized = false;

function normalizeUrl(value) {
  const trimmed = String(value || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

export async function initApi() {
  if (initialized) return currentApiUrl;
  const stored = await AsyncStorage.getItem(API_URL_KEY);
  if (stored) {
    const normalized = normalizeUrl(stored);
    if (normalized) currentApiUrl = normalized;
  }
  initialized = true;
  return currentApiUrl;
}

export function getApiUrl() {
  return currentApiUrl;
}

export async function setApiUrl(value) {
  const next = normalizeUrl(value);
  if (!next) throw new Error('Укажите адрес сайта');
  currentApiUrl = next;
  initialized = true;
  await AsyncStorage.setItem(API_URL_KEY, next);
  return next;
}

export async function getStoredToken() {
  return await AsyncStorage.getItem(AUTH_TOKEN_KEY);
}

export async function setStoredToken(token) {
  await AsyncStorage.setItem(AUTH_TOKEN_KEY, token);
}

export async function clearStoredToken() {
  await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
}

export async function apiRequest(
  path,
  { method = 'GET', body, token, headers = {} } = {},
) {
  const base = await initApi();
  let authToken = token;
  if (authToken === undefined) {
    authToken = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
  }

  const requestHeaders = { Accept: 'application/json', ...headers };
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (authToken) requestHeaders.Authorization = `Bearer ${authToken}`;

  try {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const raw = await response.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = null;
    }
    return {
      ok: response.ok,
      status: response.status,
      data,
      errors: data && data.errors ? data.errors : {},
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      errors: {
        network:
          'Сайт недоступен. Запустите его через start.bat и проверьте адрес в настройках.',
      },
    };
  }
}

export function assetUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${currentApiUrl}${path}`;
}

export function firstError(errors, fallback = 'Не удалось выполнить запрос.') {
  const values = Object.values(errors || {}).filter(Boolean);
  return values.length ? String(values[0]) : fallback;
}
