import type { ActiveShift, ApiEnvelope, ListParams } from '@/types/api';
import type { ClosePreview, CurrentMeta, ShiftDetailedSummary, ShiftFilterUser, ShiftListRow } from '@/types/shifts';
import { get, post } from './client';

export type ShiftCloseResponseData = {
  book1_reconciliation_status?: string | null;
  book1_adjustment_deferred?: boolean;
};

export const shiftsAPI = {
  filterUsers: (params?: { branch_id?: string }) => get<ShiftFilterUser[]>('/shifts/filter-users', params),
  current: (branchId?: string | null) =>
    get<ActiveShift | null>('/shifts/current', branchId ? { branch_id: branchId } : undefined) as Promise<
      ApiEnvelope<ActiveShift | null> & { meta?: CurrentMeta }
    >,
  list: (params?: ListParams & {
    from_date?: string;
    to_date?: string;
    status?: 'open' | 'closed';
    user_id?: number;
    branch_id?: string;
  }) => get<ShiftListRow[]>('/shifts', params),
  open: (payload: {
    vault_id?: string | null;
    drawer_financial_account_id?: string | null;
    starting_cash: number | string;
    opening_cash_source?: 'vault' | 'manual' | 'zero' | 'retained_in_drawer' | 'internal_transfer' | 'external_classified';
    opening_source_financial_account_id?: string | null;
    opening_reference?: string | null;
    for_user_id?: number;
    print_sequence_start?: number;
  }, branchId: string) =>
    post<ActiveShift>(
      '/shifts/open',
      { ...payload, branch_id: branchId },
      { 'X-Branch-Id': branchId },
    ),
  previewClose: (shiftId: string) => get<ClosePreview>(`/shifts/${shiftId}/preview-close`),
  close: (
    shiftId: string,
    payload: {
      actual_cash?: number | string;
      deposit_amount?: number | string;
      deposit_vault_id?: string;
      deposit_financial_account_id?: string;
      vault_settlement_direction?: 'deposit' | 'withdraw';
      notes?: string;
    },
  ) => post<ShiftCloseResponseData>(`/shifts/${shiftId}/close`, payload),
  getSummary: (shiftId: string, params?: { branch_id?: string }) => get<ShiftDetailedSummary>(`/shifts/${shiftId}/summary`, params),
  reverseSettlement: (shiftId: string, reason: string) =>
    post(`/shifts/${shiftId}/settlement/reverse`, { reason }),
  resettle: (shiftId: string, payload: { transfer_amount: number | string; destination_vault_id?: string | null; reason: string }) =>
    post(`/shifts/${shiftId}/settlement/resettle`, payload),
};
