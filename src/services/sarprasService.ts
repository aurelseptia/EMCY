import { firebaseAuth } from './firebase';
import type {
  SarprasCategory,
  SarprasDataResponse,
  SarprasLocation,
  SarprasLocationDetail,
  SarprasPaginatedResponse,
  SarprasPingResponse,
  SarprasProduct,
  SarprasProductDetail,
  SarprasProductType,
  SarprasStock,
  SarprasUnit,
} from '../types/sarpras';

export class SarprasApiError extends Error {
  status: number;
  retryAfter?: number;

  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.name = 'SarprasApiError';
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_CACHE_TTL_MS = 60 * 60 * 1000; // 1 jam sesuai panduan integrasi Sarpras
const cache = new Map<string, CacheEntry<unknown>>();

function getProxyBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_SARPRAS_PROXY_URL
      ? String(import.meta.env.VITE_SARPRAS_PROXY_URL).trim()
      : '';
  return (configured || '/api/sarpras').replace(/\/+$/, '');
}

function buildQuery(params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    searchParams.set(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

function mapHttpErrorMessage(status: number, serverMessage?: string): string {
  if (status === 401) {
    return 'Koneksi ke Sarpras ditolak (401). Periksa SARPRAS_API_KEY di .env atau konfigurasi proxy.';
  }
  if (status === 404) {
    return 'Data tidak ditemukan di Sarpras (404).';
  }
  if (status === 405) {
    return 'Metode tidak diizinkan (405). API Sarpras hanya mendukung GET.';
  }
  if (status === 429) {
    return 'Batas permintaan API Sarpras tercapai (120/menit). Silakan coba lagi sebentar.';
  }
  if (status === 503 && serverMessage) {
    return serverMessage;
  }
  if (status >= 500) {
    return serverMessage || `Server Sarpras sedang bermasalah (${status}). Silakan coba lagi.`;
  }
  return serverMessage || `Permintaan ke API Sarpras gagal (${status}).`;
}

async function sarprasFetch<T>(path: string, signal?: AbortSignal): Promise<T> {
  const url = `${getProxyBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (firebaseAuth?.currentUser) {
    try {
      const idToken = await firebaseAuth.currentUser.getIdToken();
      if (idToken) {
        headers['X-Firebase-Token'] = idToken;
      }
    } catch {
      // Abaikan bila gagal mengambil token (mis. mode tes)
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new SarprasApiError(
      'Tidak dapat terhubung ke proxy API Sarpras. Pastikan server dev atau proxy aktif.',
      0
    );
  }

  let body: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      body = await response.json();
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const serverMessage =
      body && typeof body === 'object' && 'message' in body && typeof (body as { message?: unknown }).message === 'string'
        ? (body as { message: string }).message
        : undefined;
    const retryAfterHeader = response.headers.get('retry-after');
    const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : undefined;
    throw new SarprasApiError(
      mapHttpErrorMessage(response.status, serverMessage),
      response.status,
      Number.isFinite(retryAfter) ? retryAfter : undefined
    );
  }

  return body as T;
}

async function withCache<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = DEFAULT_CACHE_TTL_MS,
  bypassCache = false
): Promise<T> {
  if (!bypassCache) {
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as T;
    }
  }
  const value = await loader();
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

async function fetchAllPages<T>(
  basePath: string,
  params?: Record<string, string | number | boolean | undefined>,
  signal?: AbortSignal
): Promise<T[]> {
  let page = 1;
  const results: T[] = [];

  while (true) {
    const query = buildQuery({ ...params, per_page: 200, page });
    const res = await sarprasFetch<SarprasPaginatedResponse<T>>(`${basePath}${query}`, signal);
    results.push(...(res.data || []));
    const lastPage = res.meta?.last_page ?? page;
    if (page >= lastPage) {
      return results;
    }
    page += 1;
  }
}

export const sarprasService = {
  clearCache(): void {
    cache.clear();
  },

  async ping(signal?: AbortSignal): Promise<SarprasPingResponse> {
    return sarprasFetch<SarprasPingResponse>('/ping', signal);
  },

  async getUnits(options?: { forceRefresh?: boolean; signal?: AbortSignal }): Promise<SarprasUnit[]> {
    return withCache(
      'units',
      async () => {
        const res = await sarprasFetch<SarprasDataResponse<SarprasUnit[]>>('/units', options?.signal);
        return res.data || [];
      },
      DEFAULT_CACHE_TTL_MS,
      options?.forceRefresh
    );
  },

  async getCategories(params?: {
    unit_id?: number;
    page?: number;
    per_page?: number;
    signal?: AbortSignal;
  }): Promise<SarprasPaginatedResponse<SarprasCategory>> {
    const { signal, ...queryParams } = params || {};
    return sarprasFetch<SarprasPaginatedResponse<SarprasCategory>>(
      `/categories${buildQuery(queryParams)}`,
      signal
    );
  },

  async getLocations(params?: {
    rooms_only?: boolean;
    parent_id?: number;
    unit_id?: number;
    q?: string;
    page?: number;
    per_page?: number;
    signal?: AbortSignal;
  }): Promise<SarprasPaginatedResponse<SarprasLocation>> {
    const { signal, ...queryParams } = params || {};
    return sarprasFetch<SarprasPaginatedResponse<SarprasLocation>>(
      `/locations${buildQuery(queryParams)}`,
      signal
    );
  },

  async getAllLocations(options?: {
    rooms_only?: boolean;
    unit_id?: number;
    forceRefresh?: boolean;
    signal?: AbortSignal;
  }): Promise<SarprasLocation[]> {
    const cacheKey = `locations:${options?.rooms_only ? 'rooms' : 'all'}:${options?.unit_id ?? 'any'}`;
    return withCache(
      cacheKey,
      () =>
        fetchAllPages<SarprasLocation>(
          '/locations',
          {
            rooms_only: options?.rooms_only ? 1 : undefined,
            unit_id: options?.unit_id,
          },
          options?.signal
        ),
      DEFAULT_CACHE_TTL_MS,
      options?.forceRefresh
    );
  },

  /**
   * Mengambil detail satu ruangan beserta seluruh stok aset di dalamnya.
   * Sengaja tidak di-cache lama agar selalu mencerminkan mutasi/opname terbaru.
   */
  async getLocationDetail(id: number, signal?: AbortSignal): Promise<SarprasLocationDetail> {
    const res = await sarprasFetch<SarprasDataResponse<SarprasLocationDetail>>(
      `/locations/${id}`,
      signal
    );
    return res.data;
  },

  async getProducts(params?: {
    type?: SarprasProductType;
    category_id?: number;
    unit_id?: number;
    q?: string;
    page?: number;
    per_page?: number;
    signal?: AbortSignal;
  }): Promise<SarprasPaginatedResponse<SarprasProduct>> {
    const { signal, ...queryParams } = params || {};
    return sarprasFetch<SarprasPaginatedResponse<SarprasProduct>>(
      `/products${buildQuery(queryParams)}`,
      signal
    );
  },

  async getProductDetail(id: number, signal?: AbortSignal): Promise<SarprasProductDetail> {
    const res = await sarprasFetch<SarprasDataResponse<SarprasProductDetail>>(
      `/products/${id}`,
      signal
    );
    return res.data;
  },

  async getStocks(params?: {
    location_id?: number;
    product_id?: number;
    unit_id?: number;
    min_bad?: number;
    page?: number;
    per_page?: number;
    signal?: AbortSignal;
  }): Promise<SarprasPaginatedResponse<SarprasStock>> {
    const { signal, ...queryParams } = params || {};
    return sarprasFetch<SarprasPaginatedResponse<SarprasStock>>(
      `/stocks${buildQuery(queryParams)}`,
      signal
    );
  },

  async getAllStocks(params?: {
    location_id?: number;
    product_id?: number;
    unit_id?: number;
    min_bad?: number;
    signal?: AbortSignal;
  }): Promise<SarprasStock[]> {
    const { signal, ...queryParams } = params || {};
    return fetchAllPages<SarprasStock>('/stocks', queryParams, signal);
  },
};
