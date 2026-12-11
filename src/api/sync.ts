import type { PosCatalog, SalesChannelPricingContract } from '@/types/api';
import type { LegacyPendingOfflineOrder } from '@/types/offline';
import { MOBILE_CLIENT_VERSION, getOrCreateMobilePosDeviceId } from '@/utils/posDeviceId';
import { get, post } from './client';
import { posAPI } from './pos';

export type PullPosDataParams = {
  price_defining_options_version?: number;
  products_page?: number;
  products_per_page?: number;
  customers_limit?: number;
  pricing_contract?: SalesChannelPricingContract;
};

export type PushOfflineOrderResult = {
  client_uuid: string;
  status: 'created' | 'duplicate' | 'error' | 'conflict';
  sale_id?: number;
  invoice_number?: string | null;
  print_sequence?: number | null;
  message?: string;
  code?: string;
  allowed_actions?: string[];
};

export type OfflineReconcileOutcome = 'acknowledged' | 'not_posted' | 'requires_operator_action';

export type ReconcileOfflineOrderResponse = {
  status?: string;
  message?: string;
  outcome?: OfflineReconcileOutcome;
  code?: string;
  sale_id?: number | null;
  server_status?: string;
  recoverable?: boolean;
  allowed_actions?: string[];
  details?: Record<string, unknown>;
  data?: {
    client_uuid?: string;
    sale_id?: number | null;
    invoice_number?: string | null;
    print_sequence?: number | null;
    branch_id?: string;
    total?: string | number;
    paid?: string | number;
    already_processed?: boolean;
    economics_match?: boolean;
    server_status?: string;
  };
};

export type OfflineRecoveryState =
  | 'ALREADY_POSTED_MATCH'
  | 'NOT_POSTED_MATCH'
  | 'ECONOMIC_MISMATCH'
  | 'POSTING_UNCERTAIN'
  | 'ACCOUNT_REPAIR_REQUIRED'
  | 'UNAUTHORIZED_OR_WRONG_SCOPE'
  | 'CONNECTIVITY_FAILURE'
  | 'SESSION_EXPIRED'
  | 'VALIDATION_REJECTED'
  | 'SERVER_FAILURE'
  | 'LOCAL_RECEIPT_CHANGED'
  | 'PREFLIGHT_REQUEST_FAILED';

export type OfflineRecoveryReview = {
  state: OfflineRecoveryState;
  can_supervise?: boolean;
  decision?: string;
  account_line_id?: string;
  details?: { device_fingerprint?: string; server_fingerprint?: string; differing_fields?: string[] };
  receipt?: {
    client_uuid: string;
    branch_id: string;
    sale_id: number;
    total: string | number;
    paid: string | number;
    economics_match: boolean;
  };
  service_charge_recovery?: {
    settings_drift_suspected?: boolean;
    has_signed_policy_snapshot?: boolean;
    policy_status?: 'VERIFIED' | 'INVALID' | 'EXPIRED' | 'SUPERSEDED' | 'UNAVAILABLE' | string;
    policy_status_reason?: string | null;
    historical_gate_enabled?: boolean;
    historical_correction_present?: boolean;
    original_service_charge?: number;
    live_expected_service_charge?: number;
    guidance?: string;
  };
};

export type DeviceHeartbeatPayload = {
  device_id: string;
  device_name?: string;
  branch_id: string;
  app_version?: string;
  shift_id?: string;
  pending_client_uuids: string[];
  failed_client_uuids: string[];
};

export type PosAuditEntry = {
  client_uuid: string;
  event: string;
  occurred_at: string;
  device_id?: string;
  branch_id?: string;
  metadata?: Record<string, unknown>;
};

export async function pullFullPosCatalog(
  branchId?: string | null,
  options: {
    productsPerPage?: number;
    customersLimit?: number;
    pricingContract?: SalesChannelPricingContract;
  } = {},
): Promise<{ status: string; message?: string; data: PosCatalog }> {
  const productsPerPage = options.productsPerPage ?? 300;
  const customersLimit = options.customersLimit ?? 500;
  const first = await posAPI.pullCatalog(branchId, {
    products_page: 1,
    products_per_page: productsPerPage,
    customers_limit: customersLimit,
    price_defining_options_version: 1,
    ...(options.pricingContract ? { pricing_contract: options.pricingContract } : {}),
  });

  if (first.status !== 'success' || !first.data) {
    return first as { status: string; message?: string; data: PosCatalog };
  }

  const productPages = (first.data as PosCatalog & { pagination?: { products?: { last_page: number } } })
    .pagination?.products;
  if (!productPages || productPages.last_page <= 1) {
    return first as { status: string; message?: string; data: PosCatalog };
  }

  const productsById = new Map<number, PosCatalog['products'][number]>();
  (first.data.products ?? []).forEach((product) => productsById.set(Number(product.id), product));

  for (let page = 2; page <= productPages.last_page; page += 1) {
    const next = await posAPI.pullCatalog(branchId, {
      products_page: page,
      products_per_page: productsPerPage,
      customers_limit: customersLimit,
      price_defining_options_version: 1,
      ...(options.pricingContract ? { pricing_contract: options.pricingContract } : {}),
    });
    (next.data?.products ?? []).forEach((product) => {
      productsById.set(Number(product.id), product);
    });
  }

  return {
    status: first.status ?? 'success',
    message: first.message,
    data: {
      ...first.data,
      products: Array.from(productsById.values()),
    },
  };
}

export const syncAPI = {
  pullPosData: (branchId?: string | null, params?: PullPosDataParams) =>
    get<PosCatalog>('/sync/pos-data', {
      ...(branchId ? { branch_id: branchId } : {}),
      products_per_page: params?.products_per_page ?? 300,
      customers_limit: params?.customers_limit ?? 500,
      products_page: params?.products_page ?? 1,
      price_defining_options_version: 1,
      ...(params?.pricing_contract ? { pricing_contract: params.pricing_contract } : {}),
    }),

  clientCompatibility: async (clientVersion = MOBILE_CLIENT_VERSION) =>
    get<Record<string, unknown>>(
      '/system/client-compatibility',
      { client_version: clientVersion },
      { 'X-Client-Version': clientVersion },
    ),

  issueOfflineRecoveryIdentities: async (branchId: string, deviceId?: string) => {
    const resolvedDeviceId = deviceId ?? (await getOrCreateMobilePosDeviceId());
    return post<string[]>(
      '/sync/offline-recovery-identities',
      { device_id: resolvedDeviceId },
      { 'X-Branch-Id': branchId },
    );
  },

  reconcileOfflineOrder: (
    clientUuid: string,
    order: Record<string, unknown>,
    branchId?: string | null,
  ) =>
    post<ReconcileOfflineOrderResponse['data']>(
      `/sync/offline-orders/${clientUuid}/reconcile`,
      { order },
      branchId ? { 'X-Branch-Id': branchId } : undefined,
    ) as unknown as Promise<ReconcileOfflineOrderResponse>,

  recoveryPreflight: async (
    clientUuid: string,
    order: Record<string, unknown>,
    branchId?: string | null,
  ): Promise<OfflineRecoveryReview> => {
    const res = await post<OfflineRecoveryReview>(
      `/sync/offline-orders/${clientUuid}/recovery-preflight`,
      { order },
      branchId ? { 'X-Branch-Id': branchId } : undefined,
    );
    return (res.data ?? { state: 'PREFLIGHT_REQUEST_FAILED' }) as OfflineRecoveryReview;
  },

  supervisedOfflineRetry: async (
    clientUuid: string,
    order: Record<string, unknown>,
    decision: string,
    reason: string,
    branchId?: string | null,
  ): Promise<OfflineRecoveryReview> => {
    const res = await post<OfflineRecoveryReview>(
      `/sync/offline-orders/${clientUuid}/supervised-retry`,
      { order, decision, reason },
      branchId ? { 'X-Branch-Id': branchId } : undefined,
    );
    return (res.data ?? { state: 'NOT_POSTED_MATCH' }) as OfflineRecoveryReview;
  },

  supervisedOfflineAccountRepair: (
    clientUuid: string,
    order: Record<string, unknown>,
    decision: string,
    clientLineId: string,
    replacementId: string,
    reason: string,
    branchId?: string | null,
  ) =>
    post(
      `/sync/offline-orders/${clientUuid}/supervised-account-repair`,
      {
        order,
        decision,
        client_line_id: clientLineId,
        replacement_financial_account_id: replacementId,
        reason,
      },
      branchId ? { 'X-Branch-Id': branchId } : undefined,
    ),

  cancelOfflineOrder: (clientUuid: string, reason: string, branchId?: string | null) =>
    post(
      `/sync/offline-orders/${clientUuid}/cancel`,
      { reason },
      branchId ? { 'X-Branch-Id': branchId } : undefined,
    ),

  logDismissedFailedSync: (
    payload: { client_uuids: string[]; action: string; reason?: string },
    branchId?: string | null,
  ) =>
    post(
      '/sync/offline-orders/dismiss-audit',
      payload,
      branchId ? { 'X-Branch-Id': branchId } : undefined,
    ),

  postDeviceHeartbeat: (payload: DeviceHeartbeatPayload) =>
    post('/sync/device-heartbeat', payload, { 'X-Branch-Id': payload.branch_id }),

  postPosAuditEvents: (events: PosAuditEntry[], branchId: string) =>
    post('/sync/pos-audit-events', { events }, { 'X-Branch-Id': branchId }),
};

export type { LegacyPendingOfflineOrder };
