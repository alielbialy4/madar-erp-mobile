import { create, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { env } from '@/config/env';
import type { ApiEnvelope, AuthSession, Branch } from '@/types/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { i18n } from '@/i18n';
import { I18N_LANGUAGE_STORAGE_KEY, normalizeAppLanguage } from '@/i18n/locale';
import { secureGet, storageGet, storageKeys } from '@/services/storage';
import { canAttachSessionCredentials, getBranchGeneration, getSessionGeneration, isBranchContextReady } from '@/services/session/generation';
import { normalizeBranchId, StaleContextError } from './context';

type RequestContextSnapshot = {
  tenantSlug: string | null;
  branchId: string | null;
  explicitBranch: boolean;
  token: string | null;
  sessionGeneration: number;
  branchGeneration: number;
};

type ConfigWithContext = InternalAxiosRequestConfig & {
  _contextSnapshot?: RequestContextSnapshot;
  _capturedSession?: { token: string; tenantSlug: string | null; sessionGeneration: number };
};

type UnauthorizedHandler = (snapshot?: RequestContextSnapshot) => Promise<void> | void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
const unauthorizedInFlight = new Map<number, Promise<void>>();

export function setUnauthorizedHandler(handler: UnauthorizedHandler) {
  unauthorizedHandler = handler;
}

export { normalizeBranchId, StaleContextError };

export class CommittedMutationContextError extends Error {
  readonly code = 'COMMITTED_CONTEXT_CHANGED' as const;
  readonly committed = true;
  readonly acknowledgement: unknown;
  readonly transactionId: string | number | null;
  readonly requestContext: Omit<RequestContextSnapshot, 'token'>;

  constructor(acknowledgement: unknown, snapshot: RequestContextSnapshot) {
    super('تم حفظ العملية على الخادم، لكن تغيّر الحساب أو الفرع قبل تحديث الشاشة. لا تُعد العملية؛ افتح سجلها في سياقها الأصلي.');
    this.name = 'CommittedMutationContextError';
    this.acknowledgement = acknowledgement;
    this.transactionId = findTransactionId(acknowledgement);
    const { token: _token, ...safeContext } = snapshot;
    this.requestContext = safeContext;
  }
}

export class MutationOutcomeUnknownContextError extends Error {
  readonly code = 'MUTATION_OUTCOME_UNKNOWN' as const;
  readonly committed = false;
  readonly acknowledgement: unknown;
  readonly transactionId: string | number | null;
  readonly requestContext: Omit<RequestContextSnapshot, 'token'>;

  constructor(acknowledgement: unknown, snapshot: RequestContextSnapshot) {
    super('تغيّر الحساب أو الفرع ولم يرسل الخادم إقرارًا واضحًا بنتيجة العملية. راجع سجل العمليات في سياقها الأصلي قبل إعادة المحاولة.');
    this.name = 'MutationOutcomeUnknownContextError';
    this.acknowledgement = acknowledgement;
    this.transactionId = findTransactionId(acknowledgement);
    const { token: _token, ...safeContext } = snapshot;
    this.requestContext = safeContext;
  }
}

function findTransactionId(value: unknown, depth = 0): string | number | null {
  if (!value || typeof value !== 'object' || depth > 3) return null;
  const record = value as Record<string, unknown>;
  for (const key of ['transaction_id', 'sale_id', 'receipt_id', 'payment_id', 'id', 'uuid']) {
    const candidate = record[key];
    if (typeof candidate === 'string' || typeof candidate === 'number') return candidate;
  }
  for (const key of ['data', 'sale', 'receipt', 'payment', 'transaction']) {
    const nested = findTransactionId(record[key], depth + 1);
    if (nested !== null) return nested;
  }
  return null;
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

async function getTenantSlug(session?: AuthSession | null): Promise<string | null> {
  if (session?.tenant_slug) return session.tenant_slug;
  return storageGet<string>(storageKeys.tenantSlug);
}

async function resolveBranchHeader(
  config: InternalAxiosRequestConfig,
): Promise<string | null> {
  const explicit = normalizeBranchId(config.headers?.['X-Branch-Id']);
  if (explicit) return explicit;
  const params = config.params as Record<string, unknown> | undefined;
  const fromParams = normalizeBranchId(params?.branch_id);
  if (fromParams) return fromParams;
  const mode = await storageGet<'branch' | 'global'>(storageKeys.branchViewMode);
  if (mode === 'global') return null;
  const activeBranch = await storageGet<Branch>(storageKeys.activeBranch);
  return normalizeBranchId(activeBranch?.id);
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
  const contextConfig = config as ConfigWithContext;
  const capturedSession = contextConfig._capturedSession;
  const startSessionGeneration = getSessionGeneration();
  const startBranchGeneration = getBranchGeneration();
  const normalizedPath = String(config.url ?? '').replace(/^\/+/, '');
  const isBranchBootstrapOrSwitch = ['auth/branches', 'auth/current-branch'].includes(normalizedPath);
  const isSessionControl = /^auth\/(login|logout|me)$/.test(normalizedPath);
  if (canAttachSessionCredentials() && !isBranchContextReady() && !isBranchBootstrapOrSwitch && !isSessionControl) {
    throw new StaleContextError('انتظر اكتمال التحقق من صلاحية الفرع قبل تحميل بياناته.');
  }
  const session = capturedSession
    ? ({ token: capturedSession.token, tenant_slug: capturedSession.tenantSlug } as AuthSession)
    : canAttachSessionCredentials()
      ? await secureGet<AuthSession>(storageKeys.authSession)
      : null;
  const requestedTenant = String(config.headers?.['X-Tenant-Slug'] ?? '').trim() || null;
  const tenantSlug = capturedSession?.tenantSlug ?? requestedTenant ?? await getTenantSlug(session);
  const locale = await resolveLocaleHeader();
  config.headers.set('Accept-Language', locale);

  if (tenantSlug) config.headers.set('X-Tenant-Slug', tenantSlug);
  else config.headers.delete('X-Tenant-Slug');

  if (session?.token) config.headers.set('Authorization', `Bearer ${session.token}`);
  else config.headers.delete('Authorization');

  if (config.params && typeof config.params === 'object' && !Array.isArray(config.params)) {
    const normalizedParams: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(config.params as Record<string, unknown>)) {
      if (v === undefined) continue;
      normalizedParams[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
    }
    config.params = normalizedParams;
  }

  const explicitHeader = normalizeBranchId(config.headers?.['X-Branch-Id']);
  const params = config.params as Record<string, unknown> | undefined;
  const explicitParam = normalizeBranchId(params?.branch_id);
  const explicitBranch = Boolean(explicitHeader || explicitParam);
  const branchContextHeaderBypass = isBranchBootstrapOrSwitch && !explicitBranch;
  const branchId = branchContextHeaderBypass ? null : await resolveBranchHeader(config);
  if (branchId) config.headers.set('X-Branch-Id', branchId);
  else config.headers.delete('X-Branch-Id');

  if (!capturedSession && (startSessionGeneration !== getSessionGeneration() || startBranchGeneration !== getBranchGeneration())) {
    throw new StaleContextError('تم إلغاء الطلب قبل إرساله بسبب انتقال الحساب أو الفرع.');
  }
  contextConfig._contextSnapshot = {
    tenantSlug: tenantSlug ?? null,
    branchId: branchId ?? null,
    explicitBranch,
    token: session?.token ?? null,
    sessionGeneration: capturedSession?.sessionGeneration ?? startSessionGeneration,
    branchGeneration: startBranchGeneration,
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
    const isAccessibleBranchList = reqUrl.includes('/auth/branches');
    const isBranchSwitchEndpoint = reqUrl.includes('/auth/current-branch');
    const snapshot = (response.config as ConfigWithContext | undefined)?._contextSnapshot;
    if (!isAuthEndpoint && snapshot) {
      const currentSession = await secureGet<AuthSession>(storageKeys.authSession);
      const currentTenant = await getTenantSlug(currentSession);
      const currentToken = currentSession?.token ?? null;
      let staleContext = snapshot.sessionGeneration !== getSessionGeneration() ||
        snapshot.token !== currentToken || snapshot.tenantSlug !== (currentTenant ?? null);
      if (!isAccessibleBranchList && !isBranchSwitchEndpoint && snapshot.branchGeneration !== getBranchGeneration()) staleContext = true;
      if (!isAccessibleBranchList && !isBranchSwitchEndpoint && !snapshot.explicitBranch) {
        const mode = await storageGet<'branch' | 'global'>(storageKeys.branchViewMode);
        const activeBranch = await storageGet<Branch>(storageKeys.activeBranch);
        const currentBranch = mode === 'global'
          ? null
          : normalizeBranchId(activeBranch?.id);
        staleContext ||= snapshot.branchId !== currentBranch;
      }
      if (staleContext) {
        if (isReadMethod) return Promise.reject(new StaleContextError());
        const envelope = response.data as ApiEnvelope | undefined;
        if (envelope?.status === 'error') {
          return Promise.reject(new StaleContextError(
            envelope.message
              ? `رفض الخادم العملية: ${envelope.message}`
              : 'رفض الخادم العملية قبل حفظها، وتغيّر سياق العرض أثناء الطلب.',
          ));
        }
        if (envelope?.status !== 'success') {
          return Promise.reject(new MutationOutcomeUnknownContextError(response.data, snapshot));
        }
        return Promise.reject(new CommittedMutationContextError(response.data, snapshot));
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
              void useAuthStore.getState().refreshMe().catch(() => undefined);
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
      const generation = snapshot?.sessionGeneration ?? getSessionGeneration();
      let invalidation = unauthorizedInFlight.get(generation);
      if (!invalidation) {
        // Register the shared promise before any storage read so concurrent 401s coalesce.
        const operation = (async () => {
          if (snapshot) {
            if (snapshot.sessionGeneration !== getSessionGeneration()) return;
            const currentSession = await secureGet<AuthSession>(storageKeys.authSession);
            const currentTenant = await getTenantSlug(currentSession);
            if (
              snapshot.sessionGeneration !== getSessionGeneration() ||
              snapshot.token !== (currentSession?.token ?? null) ||
              snapshot.tenantSlug !== (currentTenant ?? null)
            ) return;
          }
          await unauthorizedHandler?.(snapshot);
        })();
        invalidation = operation.finally(() => {
          unauthorizedInFlight.delete(generation);
        });
        unauthorizedInFlight.set(generation, invalidation);
      }
      await invalidation;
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

/** Revoke a captured session after local logout without reading or attaching a newer login. */
export async function postCapturedSession<T = unknown>(
  url: string,
  token: string,
  tenantSlug: string | null,
  timeoutMs = 2500,
): Promise<ApiEnvelope<T>> {
  const response = await apiClient.post<ApiEnvelope<T>>(url, undefined, {
    timeout: timeoutMs,
    _capturedSession: { token, tenantSlug, sessionGeneration: getSessionGeneration() },
  } as InternalAxiosRequestConfig & { _capturedSession: NonNullable<ConfigWithContext['_capturedSession']> });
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

function setFormDataValue(formData: FormData, key: string, value: string): void {
  const rnParts = (formData as unknown as { _parts?: [string, unknown][] })._parts;
  if (Array.isArray(rnParts)) {
    const firstMatch = rnParts.findIndex(([name]) => name === key);
    const filtered = rnParts.filter(([name]) => name !== key);
    filtered.splice(firstMatch < 0 ? filtered.length : Math.min(firstMatch, filtered.length), 0, [key, value]);
    rnParts.splice(0, rnParts.length, ...filtered);
    return;
  }
  if (typeof formData.set === 'function') {
    formData.set(key, value);
    return;
  }
  if (typeof formData.has === 'function' && formData.has(key)) {
    throw new Error('This FormData implementation cannot replace an existing method override safely.');
  }
  formData.append(key, value);
}

export async function putMultipart<T = unknown>(url: string, formData: FormData): Promise<ApiEnvelope<T>> {
  setFormDataValue(formData, '_method', 'PUT');
  const response = await apiClient.post<ApiEnvelope<T>>(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

/** Binary export responses (reports export, valuation export, etc.). */
export async function postBlob(url: string, data?: unknown): Promise<Blob> {
  try {
    const response = await apiClient.post(url, data ?? {}, {
      responseType: 'blob',
      headers: { Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf,*/*' },
    });
    return response.data as Blob;
  } catch (err: any) {
    const blob = err?.response?.data;
    if (blob && typeof blob.text === 'function') {
      try {
        const text = await blob.text();
        if (text && text.trim().startsWith('{')) {
          err.response.data = JSON.parse(text);
        }
      } catch {
        // Keep original blob error when not JSON
      }
    }
    throw err;
  }
}

export type AuthenticatedDownloadTarget = {
  url: string;
  headers: Record<string, string>;
  assertContextFresh: () => Promise<void>;
};

/**
 * Resolves a fully-qualified URL and authenticated tenant/branch headers for native
 * `FileSystem.downloadAsync` transfers while enforcing the same session/branch generation
 * isolation as `apiClient`.
 */
export async function buildAuthenticatedDownloadTarget(
  url: string,
  params?: RequestParams,
): Promise<AuthenticatedDownloadTarget> {
  const startSessionGeneration = getSessionGeneration();
  const startBranchGeneration = getBranchGeneration();
  if (canAttachSessionCredentials() && !isBranchContextReady()) {
    throw new StaleContextError('انتظر اكتمال التحقق من صلاحية الفرع قبل تحميل الملف.');
  }
  const session = canAttachSessionCredentials()
    ? await secureGet<AuthSession>(storageKeys.authSession)
    : null;
  const tenantSlug = await getTenantSlug(session);
  const locale = await resolveLocaleHeader();

  let normalizedParams: Record<string, unknown> | undefined;
  if (params && typeof params === 'object' && !Array.isArray(params)) {
    normalizedParams = {};
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '') continue;
      normalizedParams[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
    }
  }

  const explicitParam = normalizeBranchId(normalizedParams?.branch_id);
  let branchId = explicitParam;
  if (!branchId) {
    const mode = await storageGet<'branch' | 'global'>(storageKeys.branchViewMode);
    if (mode !== 'global') {
      const activeBranch = await storageGet<Branch>(storageKeys.activeBranch);
      branchId = normalizeBranchId(activeBranch?.id);
    }
  }

  if (startSessionGeneration !== getSessionGeneration() || startBranchGeneration !== getBranchGeneration()) {
    throw new StaleContextError('تم إلغاء التنزيل قبل بدئه بسبب انتقال الحساب أو الفرع.');
  }

  const headers: Record<string, string> = {
    Accept: '*/*',
    'Accept-Language': locale,
  };
  if (tenantSlug) headers['X-Tenant-Slug'] = tenantSlug;
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  if (branchId) headers['X-Branch-Id'] = branchId;

  const base = String(apiClient.defaults.baseURL ?? env.apiUrl).replace(/\/+$/, '');
  const path = url.startsWith('/') ? url : `/${url}`;
  const query = apiClient.getUri({ url: '', params: normalizedParams });
  const fullUrl = `${base}${path}${query.startsWith('?') ? query : query ? `?${query}` : ''}`;

  const snapshot: RequestContextSnapshot = {
    tenantSlug: tenantSlug ?? null,
    branchId: branchId ?? null,
    explicitBranch: Boolean(explicitParam),
    token: session?.token ?? null,
    sessionGeneration: startSessionGeneration,
    branchGeneration: startBranchGeneration,
  };

  return {
    url: fullUrl,
    headers,
    assertContextFresh: async () => {
      const currentSession = await secureGet<AuthSession>(storageKeys.authSession);
      const currentTenant = await getTenantSlug(currentSession);
      let stale =
        snapshot.sessionGeneration !== getSessionGeneration() ||
        snapshot.branchGeneration !== getBranchGeneration() ||
        snapshot.token !== (currentSession?.token ?? null) ||
        snapshot.tenantSlug !== (currentTenant ?? null);
      if (!stale && !snapshot.explicitBranch) {
        const mode = await storageGet<'branch' | 'global'>(storageKeys.branchViewMode);
        const activeBranch = await storageGet<Branch>(storageKeys.activeBranch);
        const currentBranch = mode === 'global' ? null : normalizeBranchId(activeBranch?.id);
        stale = snapshot.branchId !== currentBranch;
      }
      if (stale) {
        throw new StaleContextError('تغيّر الحساب أو الفرع أثناء التنزيل؛ أعد التنزيل في السياق الحالي.');
      }
    },
  };
}
