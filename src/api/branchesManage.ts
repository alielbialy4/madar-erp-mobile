import { del, get, patch, post, put, postMultipart } from './client';
import { appendPickedImage } from './formData';
import type { ListParams , PickedImage } from '@/types/api';
import type { BranchManageRow, BranchSummary } from '@/types/branches';

export type BranchSettingsPatch = {
  receipt_print_mode?: 'quality_image' | 'fast_text';
  auto_print_receipt?: boolean;
  enable_kitchen_print?: boolean;
  allow_unpaid_takeaway_kitchen_print?: boolean;
  use_server_kitchen_print_queue?: boolean;
  receipt_show_invoice_number?: boolean;
  receipt_show_invoice_barcode?: boolean;
  receipt_show_product_category?: boolean;
  receipt_show_print_sequence?: boolean;
  receipt_show_branch_name?: boolean;
  print_shift_close_report?: boolean;
  customer_printer_name?: string | null;
  /** Optional reference to a device-local PrinterProfile used by the mobile app
   * for actually dispatching the print. The desktop sets customer_printer_name
   * to a Windows printer name; mobile sets both: the name (for parity with the
   * server-side audit) and this ID (for resolving the local TCP/BT transport). */
  customer_printer_profile_id?: string | null;
  print_sequence_max?: number | null;
  print_sequence_mode?: 'branch_continuous' | 'wrap_from_one' | 'manual_start';
  receipt_footer?: string | null;
  customer_receipt_footer_message?: string | null;
  customer_receipt_developer_footer?: string | null;
  receipt_logo_url?: string | null;
  receipt_header?: string | null;
  receipt_address?: string | null;
  receipt_phone?: string | null;
  receipt_email?: string | null;
  receipt_return_policy?: string | null;
  tax_enabled?: boolean;
  tax_rate?: number;
  tax_name?: string;
  tax_inclusive?: boolean;
  service_charge_enabled?: boolean;
  service_charge_type?: 'percentage' | 'fixed';
  service_charge_value?: number;
  service_charge_apply_to?: 'dine_in' | 'delivery' | 'takeaway' | 'all';
  service_charge_label?: string;
  allow_pos_discount?: boolean;
  max_pos_manual_discount_percent?: number | null;
  allow_pos_coupon?: boolean;
  pos_accepted_payment_methods?: {
    cash: boolean;
    card: boolean;
    electronic_wallet: boolean;
    instapay: boolean;
    bank_transfer: boolean;
    payment_gateway: boolean;
    wallet: boolean;
    credit: boolean;
    layaway: boolean;
  };
  customer_receipt_font_size?: number;
  kitchen_ticket_font_size?: number;
  shift_close_font_size?: number;
  customer_receipt_logo_scale?: number;
};

export type BranchRegisterPlanRow = {
  code: string;
  name: string;
  drawer_name: string;
};

export type BranchMultiRegisterUpgradePayload = {
  registers: BranchRegisterPlanRow[];
  confirm: true;
};

export const branchesManageAPI = {
  list: (params?: ListParams) => get<BranchManageRow[]>('/branches', params),
  get: (id: string) => get<BranchManageRow>(`/branches/${id}`),
  create: (payload: Record<string, unknown>) => post<BranchManageRow>('/branches', payload),
  update: (id: string, payload: Record<string, unknown>) => put<BranchManageRow>(`/branches/${id}`, payload),
  delete: (id: string) => del(`/branches/${id}`),
  updateStatus: (id: string, status: string) => patch(`/branches/${id}/status`, { status }),
  summary: (id: string) => get<BranchSummary>(`/branches/${id}/summary`),
  posPaymentReadiness: (id: string) =>
    get<{ policy_active?: boolean; eligible_account_counts?: Record<string, number> }>(
      `/branches/${id}/pos-payment-readiness`,
    ),
  patchSettings: (id: string, settings: BranchSettingsPatch) =>
    patch<{ id: string; settings: Record<string, unknown> }>(`/branches/${id}/settings`, { settings }),
  uploadReceiptLogo: (id: string, image: PickedImage) => {
    const formData = new FormData();
    appendPickedImage(formData, 'logo', image);
    return postMultipart<{ logo_url?: string }>(`/branches/${id}/settings/logo`, formData);
  },
  getMultiRegisterUpgradePreview: (id: string, registers: BranchRegisterPlanRow[]) =>
    get<Record<string, unknown>>(`/branches/${id}/multi-register-upgrade/preflight`, { registers }),
  upgradeToMultiRegister: (id: string, payload: BranchMultiRegisterUpgradePayload) =>
    post<Record<string, unknown>>(`/branches/${id}/multi-register-upgrade`, payload),
  adoptLegacyVaultForUpgrade: (
    id: string,
    payload: { confirm: true; registers?: BranchRegisterPlanRow[]; vault_id?: string },
  ) => post<Record<string, unknown>>(`/branches/${id}/multi-register-upgrade/adopt-legacy-vault`, payload),
  reclassifyEmptyLegacyVaultForUpgrade: (
    id: string,
    payload: { confirm: true; vault_id: string; registers?: BranchRegisterPlanRow[] },
  ) =>
    post<Record<string, unknown>>(`/branches/${id}/multi-register-upgrade/reclassify-empty-legacy-vault`, payload),
};
