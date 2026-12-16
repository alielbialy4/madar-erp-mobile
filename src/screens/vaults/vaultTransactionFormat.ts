import type { VaultTransaction } from '@/api/vaults';
import { statusTone } from '@/utils/statusTone';

type TranslateFn = (key: string, options?: Record<string, unknown>) => string;

const TYPE_KEY_ALIASES: Record<string, string> = {
  deposit: 'payment_in',
  withdraw: 'payment_out',
  withdrawal: 'payment_out',
};

const REFERENCE_TYPE_AR: Record<string, string> = {
  financial_account_transfer: 'تحويل حساب مالي',
  shift_close_deposit: 'إيداع إغلاق وردية',
  FinancialAccount: 'حساب مالي',
  Sale: 'فاتورة بيع',
  SalePaymentLine: 'دفعة بيع',
  Refund: 'مرتجع',
  RefundPaymentLine: 'دفعة مرتجع',
  Expense: 'مصروف',
  ExpensePayment: 'دفعة مصروف',
  Purchase: 'فاتورة شراء',
  PurchasePayment: 'دفعة شراء',
  SupplierPayment: 'دفعة مورد',
  PayrollPayment: 'دفعة راتب',
  DriverSettlement: 'تسوية سائق',
  RegisterSession: 'جلسة درج',
  FinancialMovement: 'حركة مالية',
};

const REFERENCE_TYPE_EN: Record<string, string> = {
  financial_account_transfer: 'Account transfer',
  shift_close_deposit: 'Shift close deposit',
  FinancialAccount: 'Financial account',
  Sale: 'Sale invoice',
  SalePaymentLine: 'Sale payment',
  Refund: 'Refund',
  RefundPaymentLine: 'Refund payment',
  Expense: 'Expense',
  ExpensePayment: 'Expense payment',
  Purchase: 'Purchase',
  PurchasePayment: 'Purchase payment',
  SupplierPayment: 'Supplier payment',
  PayrollPayment: 'Payroll payment',
  DriverSettlement: 'Driver settlement',
  RegisterSession: 'Register session',
  FinancialMovement: 'Financial movement',
};

export function vaultTransactionTypeLabel(
  type: string | null | undefined,
  t: TranslateFn,
  isArabic: boolean,
): string {
  const raw = String(type ?? '').trim();
  if (!raw) return isArabic ? 'حركة مالية' : 'Transaction';
  const normalized = TYPE_KEY_ALIASES[raw] ?? raw;
  const key = `vaults.type.${normalized}`;
  const translated = t(key, { defaultValue: '' });
  if (translated && translated !== key) {
    return translated;
  }
  if (raw === 'customer_wallet_deposit') return isArabic ? 'إيداع محفظة عميل' : 'Customer wallet deposit';
  if (raw === 'customer_wallet_withdrawal') return isArabic ? 'سحب محفظة عميل' : 'Customer wallet withdrawal';
  return raw.replace(/_/g, ' ');
}

export function vaultTransactionBadgeTone(
  type?: string | null,
  direction?: string | null,
): 'default' | 'success' | 'warning' | 'danger' | 'info' {
  const normalizedType = String(type ?? '').toLowerCase();
  if (normalizedType.includes('reversal') || normalizedType.includes('refund')) return 'danger';
  if (direction === 'in') return 'success';
  if (direction === 'out') return 'warning';
  return statusTone(type);
}

export function vaultTransactionAccountLabel(item: VaultTransaction, isArabic: boolean): string {
  const name =
    cleanString(item.financial_account_name) ||
    cleanString(item.vault_name) ||
    cleanString(item.vault?.name);
  if (name) return name;
  return isArabic ? 'حساب مالي' : 'Financial account';
}

export function vaultTransactionNote(item: VaultTransaction): string | null {
  return cleanString(item.note) || cleanString(item.description) || cleanString(item.notes);
}

export function vaultTransactionTitle(
  item: VaultTransaction,
  t: TranslateFn,
  isArabic: boolean,
): string {
  return vaultTransactionNote(item) ?? vaultTransactionTypeLabel(item.type, t, isArabic);
}

export function vaultTransactionTimestamp(item: VaultTransaction): string | null {
  return cleanString(item.occurred_at) || cleanString(item.transaction_date) || cleanString(item.created_at);
}

export function vaultTransactionReferenceLabel(item: VaultTransaction, isArabic: boolean): string {
  if (typeof item.reference_no === 'string' && item.reference_no.trim() !== '') {
    return item.reference_no.trim();
  }
  if (typeof item.reference === 'string' && item.reference.trim() !== '') {
    return item.reference.trim();
  }
  if (item.reference && typeof item.reference === 'object') {
    const refObj = item.reference;
    const named = cleanString(refObj.invoice_number) || cleanString(refObj.code) || cleanString(refObj.name);
    if (named) return named;
  }

  const refTypeRaw = cleanString(item.reference_type);
  const refId = cleanString(item.reference_id) || cleanString(item.transfer_group_id);
  if (refTypeRaw) {
    const shortType = refTypeRaw.split('\\').pop() || refTypeRaw;
    const labelMap = isArabic ? REFERENCE_TYPE_AR : REFERENCE_TYPE_EN;
    const friendlyType = labelMap[shortType] ?? shortType.replace(/_/g, ' ');
    return refId ? `${friendlyType} #${shortRefId(refId)}` : friendlyType;
  }

  if (refId) {
    return `#${shortRefId(refId)}`;
  }

  return isArabic ? 'حركة مباشرة بدون مستند' : 'Direct ledger entry';
}

function cleanString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function shortRefId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}
