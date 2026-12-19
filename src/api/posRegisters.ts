import { apiClient, getSessionGeneration } from './client'

type One<T> = { status: string; data: T }

export type MobilePosRegister = {
  uuid: string
  code: string
  name: string
  is_active: boolean
  paired_device_uuid?: string | null
  drawer?: {
    financial_account_id?: string | null
    name?: string | null
    account_type?: string | null
    current_balance?: string | null
  } | null
  current_session?: {
    uuid: string
    status: string
    expected_cash?: string
    cashier?: { id?: number; name?: string | null }
    print_sequence_start?: number | null
    print_sequence_last?: number | null
  } | null
}

export type EligibleRegisterMoneySession = {
  uuid: string
  register?: { uuid?: string; code?: string; name?: string }
  cashier?: { id?: number; name?: string | null }
  drawer?: { financial_account_id?: string | null; name?: string | null; account_type?: string | null }
  expected_cash?: string | null
  opened_at?: string | null
}

export type MobileRegisterSession = {
  uuid?: string
  id?: string
  status: string
  expected_cash?: string
  expected_cash_snapshot?: string
  counted_cash?: string | null
  variance?: string | null
  register?: { uuid?: string; code?: string; name?: string }
  cashier?: { id?: number; name?: string | null }
  print_sequence_start?: number | null
  print_sequence_last?: number | null
}

export type RegisterReconciliationAdjustment = {
  id: string
  branch_id?: string
  shift_id?: string
  register_session_id: string
  source?: string
  amount: string
  direction: string
  reason?: string | null
  review_status: string
  review_note?: string | null
  created_at?: string
  register?: { uuid?: string; code?: string; name?: string }
  cashier?: { id?: number | null; name?: string | null }
  expected_cash?: string | null
  current_expected_cash?: string | null
  original_close_expected?: string | null
  counted_cash?: string | null
  variance?: string | null
  effective_variance?: string | null
  original_close_variance?: string | null
}

export type RegisterRollupSession = {
  uuid: string
  status: string
  opening_cash?: string
  expected_cash?: string
  current_expected_cash?: string | null
  original_close_expected?: string | null
  counted_cash?: string | null
  variance?: string | null
  raw_variance?: string | null
  effective_variance?: string | null
  original_close_variance?: string | null
  variance_severity?: string | null
  late_adjustment_count?: number
  server_pending_offline_count?: number
  reconciliation_state?: string | null
  last_activity_at?: string | null
  register?: { uuid?: string; code?: string; name?: string }
  cashier?: { id?: number; name?: string | null } | null
  metrics?: Record<string, string | boolean | null>
}

export type RegisterManagerDashboard = {
  open_session_count?: number
  review_required_count?: number
  server_pending_offline_count?: number
  rollup?: {
    expected_cash?: string | number | null
    counted_cash?: string | number | null
    is_count_complete?: boolean
    raw_variance?: string | number | null
    variance?: string | number | null
    total_shortage?: string | number | null
    total_overage?: string | number | null
    has_individual_variances?: boolean
    variance_severity?: string | null
    sessions?: RegisterRollupSession[]
  } | null
  registers?: Array<{
    uuid: string
    code: string
    name?: string
    reconciliation_status?: string | null
    current_session?: {
      uuid: string
      status: string
      expected_cash?: string | null
      cashier?: { id?: number; name?: string | null } | null
    } | null
  }> | null
}

function branchHeaders(branchId?: string | null): Record<string, string> | undefined {
  return branchId ? { 'X-Branch-Id': String(branchId) } : undefined;
}

const POS_REGISTERS_CACHE_TTL_MS = 15_000;
const posRegistersInFlight = new Map<string, Promise<MobilePosRegister[]>>();
const posRegistersCache = new Map<string, { ts: number; data: MobilePosRegister[] }>();

function resolveRegisterCacheKey(branchId?: string | null): string {
  let effectiveBranch = branchId ? String(branchId) : '';
  if (!effectiveBranch) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const activeId = require('@/store/branchStore').useBranchStore.getState()?.activeBranch?.id;
      if (activeId) effectiveBranch = String(activeId);
    } catch {
      // Fallback in isolated unit tests
    }
  }
  return `${getSessionGeneration()}:${effectiveBranch || 'active'}`;
}

export function clearPosRegistersCache(): void {
  posRegistersCache.clear();
  posRegistersInFlight.clear();
}

export const posRegistersAPI = {
  list: async (branchId?: string | null) => {
    const key = resolveRegisterCacheKey(branchId);
    const cached = posRegistersCache.get(key);
    if (cached && Date.now() - cached.ts < POS_REGISTERS_CACHE_TTL_MS) {
      return cached.data;
    }
    const existing = posRegistersInFlight.get(key);
    if (existing) return existing;
    const req = apiClient
      .get<One<MobilePosRegister[]>>('/pos-registers', { headers: branchHeaders(branchId) })
      .then((res) => {
        const rows = res.data.data;
        if (resolveRegisterCacheKey(branchId) === key) {
          posRegistersCache.set(key, { ts: Date.now(), data: rows });
        }
        return rows;
      })
      .finally(() => {
        if (posRegistersInFlight.get(key) === req) {
          posRegistersInFlight.delete(key);
        }
      });
    posRegistersInFlight.set(key, req);
    return req;
  },
  provisionWithDrawer: async (
    payload: { code: string; name: string; drawer_name?: string; is_active?: boolean },
    branchId?: string | null,
  ) => {
    clearPosRegistersCache();
    return (
      await apiClient.post<One<MobilePosRegister>>('/pos-registers/provision-with-drawer', payload, {
        headers: branchHeaders(branchId),
      })
    ).data.data;
  },
  update: async (id: string, payload: { name?: string; code?: string }, branchId?: string | null) => {
    clearPosRegistersCache();
    return (
      await apiClient.put<One<MobilePosRegister>>(`/pos-registers/${id}`, payload, {
        headers: branchHeaders(branchId),
      })
    ).data.data;
  },
  activate: async (id: string, branchId?: string | null) => {
    clearPosRegistersCache();
    return (
      await apiClient.post<One<MobilePosRegister>>(`/pos-registers/${id}/activate`, undefined, {
        headers: branchHeaders(branchId),
      })
    ).data.data;
  },
  deactivate: async (id: string, branchId?: string | null) => {
    clearPosRegistersCache();
    return (
      await apiClient.post<One<MobilePosRegister>>(`/pos-registers/${id}/deactivate`, undefined, {
        headers: branchHeaders(branchId),
      })
    ).data.data;
  },
  validatePairing: async (payload: { device_uuid: string; pos_register_id?: string }) =>
    (await apiClient.post<One<{ valid: boolean; reason: string | null; register: MobilePosRegister | null }>>(
      '/pos-registers/validate-pairing',
      payload,
    )).data.data,
  pair: async (id: string, payload: { device_uuid: string; device_label?: string }) => {
    clearPosRegistersCache();
    return (await apiClient.post<One<MobilePosRegister>>(`/pos-registers/${id}/pair`, payload)).data.data;
  },
  openSession: async (
    id: string,
    payload: {
      opening_cash: string;
      idempotency_key?: string;
      print_sequence_start?: number;
      cashier_user_id?: number;
    },
  ) => {
    clearPosRegistersCache();
    return (await apiClient.post<One<MobileRegisterSession>>(`/pos-registers/${id}/sessions`, payload)).data.data;
  },
  closeSession: async (
    sessionId: string,
    payload: {
      closing_counted_cash: string
      reason?: string
      has_local_pending_cash?: boolean
      idempotency_key?: string
    },
  ) => {
    clearPosRegistersCache();
    return (await apiClient.post<One<MobileRegisterSession>>(`/register-sessions/${sessionId}/close`, payload)).data.data;
  },
  forceCloseSession: async (
    sessionId: string,
    payload: { closing_counted_cash: string; reason: string; idempotency_key?: string },
  ) => {
    clearPosRegistersCache();
    return (await apiClient.post<One<MobileRegisterSession>>(`/register-sessions/${sessionId}/force-close`, payload)).data
      .data;
  },
  getSession: async (sessionId: string) =>
    (await apiClient.get<One<MobileRegisterSession>>(`/register-sessions/${sessionId}`)).data.data,
  getShiftSessionSummary: async (shiftId: string) =>
    (await apiClient.get(`/shifts/${shiftId}/register-sessions/summary`)).data.data,
  getManagerDashboard: async (shiftId: string) =>
    (await apiClient.get<One<RegisterManagerDashboard>>(`/shifts/${shiftId}/register-manager-dashboard`)).data.data,
  listReconciliationAdjustments: async (status: 'open' | 'all' | 'resolved' = 'open', params?: { shift_id?: string }) =>
    (await apiClient.get<One<{ items: RegisterReconciliationAdjustment[]; open_count: number }>>(
      '/register-reconciliation-adjustments',
      { params: { status, ...params } },
    )).data.data,
  resolveReconciliationAdjustment: async (id: string, note?: string) =>
    (await apiClient.post(`/register-reconciliation-adjustments/${id}/resolve`, { note })).data.data,
  eligibleRefundSessions: async (params?: { sale_id?: string | number; shift_id?: string }) =>
    (await apiClient.get<One<EligibleRegisterMoneySession[]>>('/eligible-register-money-sessions', { params })).data.data,
  getMultiRegisterReadiness: async (
    params?: {
      offline_pos_enabled?: boolean;
      offline_schema_version?: number;
      client_supports_register_session?: boolean;
      mobile_supports_register_session?: boolean;
    },
    branchId?: string | null,
  ) =>
    (
      await apiClient.get<One<Record<string, unknown>>>('/multi-register/readiness', {
        headers: branchHeaders(branchId),
        params: {
          client_supports_register_session: params?.client_supports_register_session === false ? 0 : 1,
          mobile_supports_register_session: params?.mobile_supports_register_session === false ? 0 : 1,
          offline_schema_version: params?.offline_schema_version ?? 3,
          offline_pos_enabled: params?.offline_pos_enabled ? 1 : 0,
        },
      })
    ).data.data,
  getMultiRegisterTransitions: async (branchId?: string | null) =>
    (
      await apiClient.get<One<Record<string, unknown>[]>>('/multi-register/transitions', {
        headers: branchHeaders(branchId),
      })
    ).data.data,
  transitionMultiRegisterMode: async (
    payload: {
      to_mode: 'multi_register' | 'legacy_shared_drawer';
      confirm: boolean;
      reasons?: unknown[];
      offline_pos_enabled?: boolean;
      offline_schema_version?: number;
    },
    branchId?: string | null,
  ) => {
    clearPosRegistersCache();
    return (
      await apiClient.post<One<Record<string, unknown>>>(
        '/multi-register/transition',
        {
          client_supports_register_session: true,
          mobile_supports_register_session: true,
          offline_schema_version: payload.offline_schema_version ?? 3,
          ...payload,
        },
        { headers: branchHeaders(branchId) },
      )
    ).data.data;
  },
}
