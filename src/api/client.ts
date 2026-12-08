import { create, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { env } from '@/config/env';
import type { ApiEnvelope, AuthSession, Branch } from '@/types/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '@/i18n';
import { I18N_LANGUAGE_STORAGE_KEY, normalizeAppLanguage } from '@/i18n/locale';
import { secureGet, storageGet, storageKeys } from '@/services/storage';
import { normalizeBranchId, StaleContextError } from './context';

export { normalizeBranchId, StaleContextError };

type UnauthorizedHandler = () => Promise<void> | void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let unauthorizedInFlight: Promise<void> | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler) {
  unauthorizedHandler = handler;
}

type RequestContextSnapshot = {
  tenantSlug: string | null;
  branchId: string | null;
  explicitBranch: boolean;
  token: string | null;
};

type ConfigWithContext = InternalAxiosRequestConfig & {
  _contextSnapshot?: RequestContextSnapshot;
};

export const apiClient = create({
  baseURL: env.apiUrl,
  timeout: env.requestTimeoutMs,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'Accept-Language': 'ar',
  },
});

async function getTenantSlug(session?: AuthSession | null): Promise<string | null> {
  if (session?.tenant_slug) return session.tenant_slug;
  return storageGet<string>(storageKeys.tenantSlug);
}

async function resolveBranchHeader(
  config: InternalAxiosRequestConfig,
  session?: AuthSession | null,
): Promise<string | null> {
  const explicit = normalizeBranchId(config.headers?.['X-Branch-Id']);
  if (explicit) return explicit;
  const params = config.params as Record<string, unknown> | undefined;
  const fromParams = normalizeBranchId(params?.branch_id);
  if (fromParams) return fromParams;
  const mode = await storageGet<'branch' | 'global'>(storageKeys.branchViewMode);
  if (mode === 'global') return null;
  const activeBranch = await storageGet<Branch>(storageKeys.activeBranch);
  return normalizeBranchId(activeBranch?.id) ?? normalizeBranchId(session?.user?.current_branch_id);
}

async function resolveLocaleHeader(): Promise<string> {
  if (i18n?.isInitialized && i18n.language) {
    return normalizeAppLanguage(i18n.language);
  }
  try {
    const stored = await AsyncStorage.getItem(I18N_LANGUAGE_STORAGE_KEY);
    if (stored) return normalizeAppLanguage(stored);
  } catch {
    // Fallback to i18n.language or default
  }
  if (i18n?.language) {
    return normalizeAppLanguage(i18n.language);
  }
  return 'ar';
}

apiClient.interceptors.request.use(async (config) => {
  const session = await secureGet<AuthSession>(storageKeys.authSession);
  const tenantSlug = await getTenantSlug(session);
  const locale = await resolveLocaleHeader();
  config.headers.set('Accept-Language', locale);

  if (tenantSlug) config.headers.set('X-Tenant-Slug', tenantSlug);
  else config.headers.delete('X-Tenant-Slug');

  if (session?.token) config.headers.set('Authorization', `Bearer ${session.token}`);
  else config.headers.delete('Authorization');

  const explicitHeader = normalizeBranchId(config.headers?.['X-Branch-Id']);
  const params = config.params as Record<string, unknown> | undefined;
  const explicitParam = normalizeBranchId(params?.branch_id);
  const explicitBranch = Boolean(explicitHeader || explicitParam);
  const branchId = await resolveBranchHeader(config, session);
  if (branchId) config.headers.set('X-Branch-Id', branchId);
  else config.headers.delete('X-Branch-Id');

  (config as ConfigWithContext)._contextSnapshot = {
    tenantSlug: tenantSlug ?? null,
    branchId: branchId ?? null,
    explicitBranch,
    token: session?.token ?? null,
  };
  return config;
});

let permissionsRefreshTimer: ReturnType<typeof setTimeout> | null = null;

apiClient.interceptors.response.use(
  async (response) => {
    const reqUrl = String(response.config?.url ?? '');
    const method = String(response.config?.method ?? 'GET').toUpperCase();
    const isReadMethod = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    const isAuthEndpoint = reqUrl.includes('/auth/me') || reqUrl.includes('/auth/login') || reqUrl.includes('/auth/logout');
    const snapshot = (response.config as ConfigWithContext | undefined)?._contextSnapshot;
    if (isReadMethod && !isAuthEndpoint && snapshot) {
      const currentSession = await secureGet<AuthSession>(storageKeys.authSession);
      const currentTenant = await getTenantSlug(currentSession);
      const currentToken = currentSession?.token ?? null;
      if (snapshot.token !== currentToken || snapshot.tenantSlug !== (currentTenant ?? null)) {
        return Promise.reject(new StaleContextError());
      }
      if (!snapshot.explicitBranch) {
        const mode = await storageGet<'branch' | 'global'>(storageKeys.branchViewMode);
        const activeBranch = await storageGet<Branch>(storageKeys.activeBranch);
        const currentBranch = mode === 'global'
          ? null
          : (normalizeBranchId(activeBranch?.id) ?? normalizeBranchId(currentSession?.user?.current_branch_id));
        if (snapshot.branchId !== currentBranch) {
          return Promise.reject(new StaleContextError());
        }
      }
    }
    if (reqUrl.includes('/auth/me') || reqUrl.includes('/auth/login')) {
      return response;
    }
    const headerV = response.headers?.['x-permissions-version'];
    if (headerV !== undefined && headerV !== null && String(headerV) !== '') {
      void (async () => {
        const { secureGet } = await import('@/services/storage');
        const { storageKeys } = await import('@/services/storage');
        const session = await secureGet<{ user?: { permissions_version?: number } }>(storageKeys.authSession);
        const local = session?.user?.permissions_version;
        if (local !== undefined && String(headerV) !== String(local)) {
          if (permissionsRefreshTimer) clearTimeout(permissionsRefreshTimer);
          permissionsRefreshTimer = setTimeout(() => {
            permissionsRefreshTimer = null;
            void import('@/store/authStore').then(({ useAuthStore }) => {
              void useAuthStore.getState().refreshMe();
            });
          }, 400);
        }
      })();
    }
    return response;
  },
  async (error: AxiosError<ApiEnvelope>) => {
    const reqUrl = String(error.config?.url ?? '');
    if (error.response?.status === 401 && unauthorizedHandler && !reqUrl.includes('/auth/login')) {
      const snapshot = (error.config as ConfigWithContext | undefined)?._contextSnapshot;
      if (snapshot) {
        const currentSession = await secureGet<AuthSession>(storageKeys.authSession);
        if (snapshot.token !== (currentSession?.token ?? null)) {
          return Promise.reject(error);
        }
      }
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

export async function del<T = unknown>(
  url: string,
  params?: RequestParams,
  headers?: Record<string, string>,
): Promise<ApiEnvelope<T>> {
  const response = await apiClient.delete<ApiEnvelope<T>>(url, { params, headers });
  return response.data;
}

export async function postMultipart<T = unknown>(url: string, formData: FormData): Promise<ApiEnvelope<T>> {
  const response = await apiClient.post<ApiEnvelope<T>>(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

const appendedMethodOverride = new WeakSet<FormData>();

function hasFormDataKey(formData: FormData, key: string): boolean {
  if (typeof formData.has === 'function') {
    return formData.has(key);
  }
  const rnParts = (formData as unknown as { _parts?: Array<[string, unknown]> })._parts;
  if (Array.isArray(rnParts)) {
    return rnParts.some(([k]) => k === key);
  }
  return appendedMethodOverride.has(formData);
}

export async function putMultipart<T = unknown>(url: string, formData: FormData): Promise<ApiEnvelope<T>> {
  if (!hasFormDataKey(formData, '_method')) {
    formData.append('_method', 'PUT');
    appendedMethodOverride.add(formData);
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
