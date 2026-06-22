import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';
const TOKEN_KEY = 'tk_explorer_auth_token';

async function getToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  }
  return await SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string | null) {
  if (Platform.OS === 'web') {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {}
    return;
  }
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

async function request(path: string, options: RequestInit = {}) {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/api${path}`, { ...options, headers });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    const message = (body && (body.detail || body.message)) || `HTTP ${res.status}`;
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }
  return body;
}

export const api = {
  // auth
  register: (email: string, password: string, name: string) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) }),
  login: (email: string, password: string) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  googleSession: (session_token: string) =>
    request('/auth/google-session', { method: 'POST', body: JSON.stringify({ session_token }) }),
  me: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  // content
  places: (category?: string, city?: string) => {
    const q = new URLSearchParams();
    if (category) q.set('category', category);
    if (city) q.set('city', city);
    const s = q.toString();
    return request(`/places${s ? `?${s}` : ''}`);
  },
  place: (id: string) => request(`/places/${id}`),
  reviews: (id: string) => request(`/places/${id}/reviews`),
  createReview: (place_id: string, rating: number, comment: string, images?: string[], source_lang?: string) =>
    request('/reviews', { method: 'POST', body: JSON.stringify({ place_id, rating, comment, images, source_lang }) }),
  suggestPlace: (body: {
    name: string; category: string; city: string; description: string;
    latitude: number; longitude: number; image?: string; tips?: string; price_level?: string;
    source_lang?: string;
  }) => request('/places/suggest', { method: 'POST', body: JSON.stringify(body) }),
  mySuggestions: () => request('/places/mine'),
  favorites: () => request('/favorites'),
  addFavorite: (place_id: string) =>
    request('/favorites', { method: 'POST', body: JSON.stringify({ place_id }) }),
  removeFavorite: (place_id: string) =>
    request(`/favorites/${place_id}`, { method: 'DELETE' }),
  tips: (category?: string) => request(`/tips${category ? `?category=${category}` : ''}`),
  weather: (lat: number, lon: number) => request(`/weather?lat=${lat}&lon=${lon}`),
  translate: (text: string, target_lang: string) =>
    request('/translate', { method: 'POST', body: JSON.stringify({ text, target_lang }) }),
  adminSuggestions: () => request('/admin/suggestions'),
  adminApprove: (place_id: string) =>
    request(`/admin/places/${place_id}/approve`, { method: 'POST' }),
};

export { getToken };
