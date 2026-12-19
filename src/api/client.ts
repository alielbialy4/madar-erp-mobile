import { create, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { env } from '@/config/env';
import type { ApiEnvelope, AuthSession, Branch } from '@/types/api';
import { secureGet, storageGet, storageKeys } from '@/services/storage';
import {
  registerBackendReachabilityProbe,
  useNetworkStore,
} from '@/store/networkStore';

type UnauthorizedHandler = () => Promise<void> | void;
type RequestWithGeneration = InternalAxiosRequestConfig & { _sessionGeneration?: number };

let unauthorizedHandler: UnauthorizedHandler | null = null;
let sessionGeneration = 0;

export function bumpSessionGeneration(): number {
  sessionGeneration += 1;
  return sessionGeneration;
}

export function getSessionGeneration(): number {
  return sessionGeneration;
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler) {
  unauthorizedHandler = handler;
}

export const apiClient = create({
  baseURL: env.apiUrl,
  timeout: env.requestTimeoutMs,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'Accept-Language': 'ar',
  },
});

registerBackendReachabilityProbe(async () => {
  try {
    await apiClient.request({
      url: '/ping',
      method: 'HEAD',
      timeout: 3500,
      validateStatus: (status) => status >= 200 && status < 500,
    });
    return true;
  } catch (err) {
    return Boolean((err as AxiosError | undefined)?.response);
  }
});

function readMemoryAuth(): { token: string | null; tenantSlug: string | null; permissionsVersion?: number } | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const state = require('@/store/authStore').useAuthStore.getState();
    if (state?.token) {
      return {
        token: state.token,
        tenantSlug: state.tenantSlug ?? null,
        permissionsVersion: state.user?.permissions_version,
      };
    }
  } catch {
    // Store unavailable in isolated unit tests — fall back to SecureStore.
  }
  return null;
}

function readMemoryBranchScope(): { resolved: boolean; branchId: string | null } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const state = require('@/store/branchStore').useBranchStore.getState();
    if (state?.viewMode === 'global') return { resolved: true, branchId: null };
    if (state?.activeBranch?.id) return { resolved: true, branchId: state.activeBranch.id };
  } catch {
    // Store unavailable in isolated unit tests — fall back to AsyncStorage.
  }
  return { resolved: false, branchId: null };
}

async function getTenantSlug(session?: AuthSession | null): Promise<string | null> {
  if (session?.tenant_slug) return session.tenant_slug;
  return storageGet<string>(storageKeys.tenantSlug);
}

async function resolveBranchHeader(config: InternalAxiosRequestConfig): Promise<string | null> {
  const explicit = config.headers?.['X-Branch-Id'];
  if (explicit) return String(explicit);
  const params = config.params as Record<string, unknown> | undefined;
  if (params?.branch_id) return String(params.branch_id);
  const memBranch = readMemoryBranchScope();
  if (memBranch.resolved) return memBranch.branchId;
  const mode = await storageGet<'branch' | 'global'>(storageKeys.branchViewMode);
  if (mode === 'global') return null;
  const activeBranch = await storageGet<Branch>(storageKeys.activeBranch);
  return activeBranch?.id ?? null;
}

apiClient.interceptors.request.use(async (config) => {
  (config as RequestWithGeneration)._sessionGeneration = sessionGeneration;
  // PERF-007: Read active auth/tenant/branch from in-memory stores instead of
  // decrypting Android Keystore + querying AsyncStorage on every single HTTP request.
  const memAuth = readMemoryAuth();
  if (memAuth?.token) {
    config.headers.set('Authorization', `Bearer ${memAuth.token}`);
    const tenantSlug = memAuth.tenantSlug || (await storageGet<string>(storageKeys.tenantSlug));
    if (tenantSlug) config.headers.set('X-Tenant-Slug', tenantSlug);
  } else {
    const session = await secureGet<AuthSession>(storageKeys.authSession);
    const tenantSlug = await getTenantSlug(session);
    if (tenantSlug) config.headers.set('X-Tenant-Slug', tenantSlug);
    if (session?.token) config.headers.set('Authorization', `Bearer ${session.token}`);
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const lang = require('@/store/localeStore').useLocaleStore.getState().language;
    if (lang) config.headers.set('Accept-Language', String(lang));
  } catch {
    // Fallback to default Accept-Language header if store is unavailable in unit tests.
  }
  const stripAllBranches = (bag: unknown): Record<string, unknown> | null => {
    if (!bag || typeof bag !== 'object' || Array.isArray(bag)) return null;
    const record = bag as Record<string, unknown>;
    if (!('__all_branches' in record)) return null;
    const clean = { ...record };
    delete clean.__all_branches;
    delete clean.branch_id;
    return clean;
  };
  const cleanParams = stripAllBranches(config.params);
  const cleanData = stripAllBranches(config.data);
  if (cleanParams) config.params = cleanParams;
  if (cleanData) config.data = cleanData;
  if (cleanParams || cleanData) {
    config.headers.delete('X-Branch-Id');
    return config;
  }
  const branchId = await resolveBranchHeader(config);
  if (branchId) config.headers.set('X-Branch-Id', branchId);
  else config.headers.delete('X-Branch-Id');
  return config;
});

let permissionsRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let unauthorizedInFlight: Promise<void> | null = null;

export function cancelPendingPermissionRefresh(): void {
  if (permissionsRefreshTimer) {
    clearTimeout(permissionsRefreshTimer);
    permissionsRefreshTimer = null;
  }
}

function isAuthLifecycleUrl(url?: string): boolean {
  if (!url) return false;
  const clean = url.split('?')[0] ?? '';
  return /\/auth\/(login|mobile-login|logout)$/.test(clean);
}

apiClient.interceptors.response.use(
  (response) => {
    useNetworkStore.getState().reportBackendReachable();
    const reqGen = (response.config as RequestWithGeneration | undefined)?._sessionGeneration;
    if (reqGen !== undefined && reqGen !== sessionGeneration) {
      return response;
    }
    const reqUrl = String(response.config?.url ?? '');
    if (reqUrl.includes('/auth/me') || reqUrl.includes('/auth/login')) {
      return response;
    }
    const headerV = response.headers?.['x-permissions-version'];
    if (headerV !== undefined && headerV !== null && String(headerV) !== '') {
      const memAuth = readMemoryAuth();
      const checkAndRefresh = (local: number | undefined) => {
        if (local !== undefined && String(headerV) !== String(local)) {
          if (permissionsRefreshTimer) clearTimeout(permissionsRefreshTimer);
          permissionsRefreshTimer = setTimeout(() => {
            permissionsRefreshTimer = null;
            void import('@/store/authStore').then(({ useAuthStore }) => {
              void useAuthStore.getState().refreshMe();
            });
          }, 400);
        }
      };
      if (memAuth) {
        checkAndRefresh(memAuth.permissionsVersion);
      } else {
        void (async () => {
          const { secureGet: sg, storageKeys: sk } = await import('@/services/storage');
          const session = await sg<{ user?: { permissions_version?: number } }>(sk.authSession);
          checkAndRefresh(session?.user?.permissions_version);
        })();
      }
    }
    return response;
  },
  async (error: AxiosError<ApiEnvelope>) => {
    const code = String(error.code ?? '').toUpperCase();
    const canceled = code === 'ERR_CANCELED' || error.name === 'CanceledError' || error.name === 'AbortError';
    if (error.response) {
      useNetworkStore.getState().reportBackendReachable();
    } else if (!canceled) {
      useNetworkStore.getState().reportBackendUnreachable();
    }
    const reqGen = (error.config as RequestWithGeneration | undefined)?._sessionGeneration;
    const isCurrentSession = reqGen === undefined || reqGen === sessionGeneration;
    if (
      error.response?.status === 401 &&
      isCurrentSession &&
      unauthorizedHandler &&
      !isAuthLifecycleUrl(error.config?.url)
    ) {
      if (!unauthorizedInFlight) {
        unauthorizedInFlight = Promise.resolve(unauthorizedHandler()).finally(() => {
          unauthorizedInFlight = null;
        });
      }
      await unauthorizedInFlight;
    }
    return Promise.reject(error);
  },
);

export type RequestParams = Record<string, unknown> | undefined;

export async function get<T = unknown>(url: string, params?: RequestParams, headers?: Record<string, string>): Promise<ApiEnvelope<T>> {
  const response = await apiClient.get<ApiEnvelope<T>>(url, { params, headers });
  return response.data;
}

export async function post<T = unknown>(url: string, data?: unknown, headers?: Record<string, string>): Promise<ApiEnvelope<T>> {
  const response = await apiClient.post<ApiEnvelope<T>>(url, data, { headers });
  return response.data;
}

export async function put<T = unknown>(url: string, data?: unknown, headers?: Record<string, string>): Promise<ApiEnvelope<T>> {
  const response = await apiClient.put<ApiEnvelope<T>>(url, data, { headers });
  return response.data;
}

export async function patch<T = unknown>(url: string, data?: unknown, headers?: Record<string, string>): Promise<ApiEnvelope<T>> {
  const response = await apiClient.patch<ApiEnvelope<T>>(url, data, { headers });
  return response.data;
}

export async function del<T = unknown>(url: string, params?: RequestParams): Promise<ApiEnvelope<T>> {
  const response = await apiClient.delete<ApiEnvelope<T>>(url, { params });
  return response.data;
}

export async function postMultipart<T = unknown>(url: string, formData: FormData): Promise<ApiEnvelope<T>> {
  const response = await apiClient.post<ApiEnvelope<T>>(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

export async function putMultipart<T = unknown>(url: string, formData: FormData): Promise<ApiEnvelope<T>> {
  if (!formData.has('_method')) {
    formData.append('_method', 'PUT');
  }
  const response = await apiClient.post<ApiEnvelope<T>>(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

/** Binary export responses (reports export, valuation export, etc.). */
export async function postBlob(url: string, data?: unknown): Promise<Blob> {
  const response = await apiClient.post(url, data ?? {}, {
    responseType: 'blob',
    headers: { Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf,*/*' },
  });
  return response.data as Blob;
}
