import { apiClient } from './client'

type One<T> = { status: string; data: T }

function branchConfig(branchId?: string) {
  return branchId ? { headers: { 'X-Branch-Id': branchId } } : undefined
}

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
  opening_cash?: string | null
  expected_cash?: string
  expected_cash_snapshot?: string
  current_expected_cash?: string | null
  original_close_expected?: string | null
  counted_cash?: string | null
  closing_counted_cash?: string | null
  variance?: string | null
  raw_variance?: string | null
  effective_variance?: string | null
  original_close_variance?: string | null
  late_sync_cash_delta?: string | null
  variance_severity?: string | null
  late_adjustment_count?: number | null
  needs_reconciliation_review?: boolean | null
  forced_close?: boolean | null
  opened_at?: string | null
  closed_at?: string | null
  cash_drawer_financial_account_id?: string | null
  drawer?: { financial_account_id?: string | null; name?: string | null; account_type?: string | null } | null
  register?: { uuid?: string; code?: string; name?: string }
  cashier?: { id?: number; name?: string | null }
  opened_by?: { id?: number; name?: string | null } | null
  closed_by?: { id?: number; name?: string | null } | null
  metrics?: Record<string, string | boolean | null> | null
  timeline?: Array<{ type: string; at?: string | null; meta?: Record<string, unknown> }> | null
  adjustments?: Array<{
    id: string
    amount: string
    direction: string
    reason?: string | null
    review_status: string
    review_note?: string | null
    reviewed_at?: string | null
  }> | null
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
  shortage?: string | number | null
  overage?: string | number | null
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
  registers?: {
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
  }[] | null
}

export type MultiRegisterRolloutRow = {
  branch_id: string
  branch_name: string
  mode?: string
  health?: string
  risk?: string
  schema?: string
  feature?: boolean
  open_shift_id?: string | null
  registers?: number
  open_sessions?: number
  device_local_status?: string | null
  vault_fa?: { code?: string } | null
  reconciliation?: { ok?: boolean; finding_count?: number } | null
  attribution?: { active_ok?: boolean; active_issue_count?: number } | null
  operator_blockers?: string[]
}

export type MultiRegisterReadinessCheck = {
  code: string
  status: 'PASS' | 'WARNING' | 'FAIL' | string
  message?: string | null
}

export type MultiRegisterReadinessAssessment = {
  ready: boolean
  current_mode?: 'legacy_shared_drawer' | 'multi_register' | string
  blockers?: string[]
  checks?: MultiRegisterReadinessCheck[]
  next_steps?: string[]
}

export type MultiRegisterTransitionRecord = {
  id: string
  from_mode?: string | null
  to_mode?: string | null
  created_at?: string | null
  actor?: { id?: number; name?: string | null } | null
}

export const posRegistersAPI = {
  list: async (branchId?: string) =>
    (await apiClient.get<One<MobilePosRegister[]>>('/pos-registers', branchConfig(branchId))).data.data,
  create: async (
    payload: {
      code: string
      name: string
      cash_drawer_financial_account_id: string
      device_label?: string | null
      is_active?: boolean
      sort_order?: number
    },
    branchId?: string,
  ) => (await apiClient.post<One<MobilePosRegister>>('/pos-registers', payload, branchConfig(branchId))).data.data,
  provisionWithDrawer: async (
    payload: {
      code: string
      name: string
      drawer_name: string
      is_active?: boolean
      sort_order?: number
    },
    branchId?: string,
  ) =>
    (
      await apiClient.post<One<MobilePosRegister>>(
        '/pos-registers/provision-with-drawer',
        payload,
        branchConfig(branchId),
      )
    ).data.data,
  update: async (
    id: string,
    payload: Partial<{
      code: string
      name: string
      cash_drawer_financial_account_id: string
      device_label: string | null
      is_active: boolean
      sort_order: number
    }>,
    branchId?: string,
  ) => (await apiClient.put<One<MobilePosRegister>>(`/pos-registers/${id}`, payload, branchConfig(branchId))).data.data,
  activate: async (id: string, branchId?: string) =>
    (await apiClient.post<One<MobilePosRegister>>(`/pos-registers/${id}/activate`, undefined, branchConfig(branchId))).data.data,
  deactivate: async (id: string, branchId?: string) =>
    (await apiClient.post<One<MobilePosRegister>>(`/pos-registers/${id}/deactivate`, undefined, branchConfig(branchId))).data.data,
  validatePairing: async (payload: { device_uuid: string; pos_register_id?: string }) =>
    (await apiClient.post<One<{ valid: boolean; reason: string | null; register: MobilePosRegister | null }>>(
      '/pos-registers/validate-pairing',
      payload,
    )).data.data,
  pair: async (id: string, payload: { device_uuid: string; device_label?: string }, branchId?: string) =>
    (await apiClient.post<One<MobilePosRegister>>(`/pos-registers/${id}/pair`, payload, branchConfig(branchId))).data.data,
  unpair: async (id: string, branchId?: string) =>
    (await apiClient.post<One<MobilePosRegister>>(`/pos-registers/${id}/unpair`, undefined, branchConfig(branchId))).data.data,
  readiness: async (branchId?: string) =>
    (await apiClient.get<One<Record<string, unknown>>>('/multi-register/readiness', branchConfig(branchId))).data.data,
  openSession: async (
    id: string,
    payload: {
      opening_cash: string
      cashier_user_id?: number
      confirm_previous_cash_removed?: boolean
      idempotency_key?: string
      print_sequence_start?: number
    },
    branchId?: string,
  ) => (await apiClient.post<One<MobileRegisterSession>>(`/pos-registers/${id}/sessions`, payload, branchConfig(branchId))).data.data,
  currentRegisterSession: async (registerId: string, branchId?: string) =>
    (await apiClient.get<One<MobileRegisterSession | null>>(`/pos-registers/${registerId}/current-session`, branchConfig(branchId))).data.data,
  closeSession: async (
    sessionId: string,
    payload: {
      closing_counted_cash: string
      reason?: string
      has_local_pending_cash?: boolean
      idempotency_key?: string
    },
    branchId?: string,
  ) => (await apiClient.post<One<MobileRegisterSession>>(`/register-sessions/${sessionId}/close`, payload, branchConfig(branchId))).data.data,
  forceCloseSession: async (
    sessionId: string,
    payload: { closing_counted_cash: string; reason: string; idempotency_key?: string },
    branchId?: string,
  ) =>
    (await apiClient.post<One<MobileRegisterSession>>(`/register-sessions/${sessionId}/force-close`, payload, branchConfig(branchId))).data
      .data,
  getSession: async (sessionId: string, branchId?: string) =>
    (await apiClient.get<One<MobileRegisterSession>>(`/register-sessions/${sessionId}`, branchConfig(branchId))).data.data,
  getShiftSessionSummary: async (shiftId: string, branchId?: string) =>
    (await apiClient.get(`/shifts/${shiftId}/register-sessions/summary`, branchConfig(branchId))).data.data,
  getManagerDashboard: async (shiftId: string, branchId?: string) =>
    (await apiClient.get<One<RegisterManagerDashboard>>(`/shifts/${shiftId}/register-manager-dashboard`, branchConfig(branchId))).data.data,
  listReconciliationAdjustments: async (
    status: 'open' | 'all' | 'resolved' = 'open',
    params?: { shift_id?: string },
    branchId?: string,
  ) =>
    (await apiClient.get<One<{ items: RegisterReconciliationAdjustment[]; open_count: number }>>(
      '/register-reconciliation-adjustments',
      {
        params: { status, ...params },
        ...(branchId ? { headers: { 'X-Branch-Id': branchId } } : {}),
      },
    )).data.data,
  resolveReconciliationAdjustment: async (id: string, note: string, branchId?: string) =>
    (await apiClient.post(`/register-reconciliation-adjustments/${id}/resolve`, { note }, branchConfig(branchId))).data.data,
  eligibleRefundSessions: async (
    params?: { sale_id?: string | number; shift_id?: string },
    branchId?: string | null,
  ) =>
    (
      await apiClient.get<One<EligibleRegisterMoneySession[]>>('/eligible-register-money-sessions', {
        params,
        ...(branchId ? { headers: { 'X-Branch-Id': branchId } } : {}),
      })
    ).data.data,
  getReadiness: async (
    params?: { offline_pos_enabled?: boolean; offline_schema_version?: number },
    branchId?: string,
  ) =>
    (
      await apiClient.get<One<MultiRegisterReadinessAssessment>>('/multi-register/readiness', {
        params: {
          client_supports_register_session: 1,
          mobile_supports_register_session: 1,
          offline_pos_enabled: params?.offline_pos_enabled === false ? 0 : 1,
          offline_schema_version: params?.offline_schema_version ?? 3,
        },
        ...(branchId ? { headers: { 'X-Branch-Id': branchId } } : {}),
      })
    ).data.data,
  getOperationsReport: async (branchId?: string) =>
    (
      await apiClient.get<One<{ branches?: MultiRegisterRolloutRow[] }>>(
        '/multi-register/operations-report',
        branchConfig(branchId),
      )
    ).data.data,
  getTransitions: async (branchId?: string) =>
    (
      await apiClient.get<One<MultiRegisterTransitionRecord[]>>(
        '/multi-register/transitions',
        branchConfig(branchId),
      )
    ).data.data,
  transitionMode: async (
    payload: {
      to_mode: 'legacy_shared_drawer' | 'multi_register'
      confirm: boolean
      reasons?: unknown[]
      offline_pos_enabled?: boolean
      offline_schema_version?: number
    },
    branchId?: string,
  ) =>
    (
      await apiClient.post('/multi-register/transition', {
        client_supports_register_session: true,
        mobile_supports_register_session: true,
        offline_pos_enabled: true,
        offline_schema_version: 3,
        ...payload,
      }, branchConfig(branchId))
    ).data,
}
