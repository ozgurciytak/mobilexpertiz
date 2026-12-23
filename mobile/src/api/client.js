import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = 'https://mobilexpertiz.vercel.app/api';

// Logout callback - AuthContext tarafından set edilir
let _logoutCallback = null;
export const setLogoutCallback = (cb) => { _logoutCallback = cb; };

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30000, // 30 saniye (daha stabil)
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: JWT token ekle
apiClient.interceptors.request.use(
  async (config) => {
    const token = await AsyncStorage.getItem('userToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Yalnızca güvenle tekrarlanabilir (idempotent) istekler için retry yapılır
const RETRYABLE_METHODS = new Set(['get', 'head', 'options', 'put', 'delete']);

// Response interceptor: 401 yönetimi + retry mantığı
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;

    // 401 Unauthorized → token süresi dolmuş, logout yap (giriş denemesi hariç)
    if (error.response?.status === 401 && !config?.url?.includes('/auth/login')) {
      await AsyncStorage.removeItem('userToken');
      await AsyncStorage.removeItem('user');
      if (_logoutCallback) {
        _logoutCallback();
      }
      return Promise.reject(error);
    }

    const method = (config?.method || 'get').toLowerCase();

    // Network hatası veya timeout için retry mekanizması (maks 3 deneme)
    if (!config || config.__retryCount >= 3 || !RETRYABLE_METHODS.has(method)) {
      return Promise.reject(error);
    }

    const isNetworkError = !error.response; // timeout veya bağlantı hatası
    const isServerError = error.response?.status >= 500;

    if (!isNetworkError && !isServerError) {
      return Promise.reject(error); // 4xx hatalarını tekrar deneme
    }

    config.__retryCount = (config.__retryCount || 0) + 1;

    // Exponential backoff: 1s, 2s, 4s
    const delay = Math.pow(2, config.__retryCount - 1) * 1000;
    await new Promise((resolve) => setTimeout(resolve, delay));

    console.log(`[API] Tekrar deneniyor (${config.__retryCount}/3): ${config.url}`);
    return apiClient(config);
  }
);

// PDF/export gibi dosya indirme linkleri için kısa ömürlü (5 dk) dosya token'ı döner.
// Oturum token'ı URL içinde asla kullanılmaz.
let cachedFileToken = null;
let cachedFileTokenExpiry = 0;
let cachedFileSessionToken = null;

export const getFileToken = async (forceRefresh = false) => {
  const sessionToken = await AsyncStorage.getItem('userToken');
  if (
    !forceRefresh &&
    cachedFileToken &&
    cachedFileSessionToken === sessionToken &&
    Date.now() < cachedFileTokenExpiry - 15000
  ) {
    return cachedFileToken;
  }
  const response = await apiClient.get('/auth/file-token');
  cachedFileToken = response.data.token;
  cachedFileSessionToken = sessionToken;
  const expiresIn = Number(response.data.expiresIn) || 300;
  cachedFileTokenExpiry = Date.now() + expiresIn * 1000;
  return cachedFileToken;
};

export default apiClient;
