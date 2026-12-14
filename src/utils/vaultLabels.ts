import i18n from '@/i18n';

const VAULT_TYPE_FALLBACK_AR: Record<string, string> = {
  opening_balance: 'رصيد افتتاحي',
  sale: 'فاتورة بيع',
  sale_payment: 'تحصيل مبيعات',
  expense: 'مصروف',
  expense_payment: 'سداد مصروف',
  payroll_payment: 'صرف رواتب',
  supplier_payment: 'دفعة مورد',
  purchase: 'فاتورة شراء',
  purchase_payment: 'سداد مشتريات',
  capital_contribution: 'إيداع رأس مال',
  owner_drawing: 'مسحوبات المالك',
  loan_received: 'استلام قرض',
  loan_repayment: 'سداد قرض',
  loan_interest_payment: 'سداد فوائد قرض',
  refund: 'مرتجع مبيعات',
  refund_payment: 'رد نقدي لمرتجع',
  payment_in: 'مقبوضات',
  payment_out: 'مدفوعات',
  transfer: 'تحويل',
  transfer_in: 'تحويل وارد',
  transfer_out: 'تحويل صادر',
  shift_close: 'إغلاق وردية',
  shift_close_transfer_in: 'تحويل إغلاق وردية (وارد)',
  shift_close_transfer_out: 'تحويل إغلاق وردية (صادر)',
  shift_close_settlement: 'تسوية إغلاق وردية',
  shift_opening_float: 'عهدة افتتاح وردية',
  external_deposit: 'إيداع خارجي',
  external_withdrawal: 'سحب خارجي',
  deposit: 'إيداع',
  withdraw: 'سحب',
  withdrawal: 'سحب',
  reversal_in: 'عكس حركة (وارد)',
  reversal_out: 'عكس حركة (صادر)',
  manual_adjustment_in: 'تسوية يدوية (إضافة)',
  manual_adjustment_out: 'تسوية يدوية (خصم)',
  adjustment: 'تسوية رصيد',
  delivery_collection: 'تحصيل توصيل من مندوب',
  driver_settlement: 'تسوية سائق',
  customer_collection: 'تحصيل من عميل',
  customer_wallet_deposit: 'شحن محفظة عميل',
  customer_wallet_withdrawal: 'خصم محفظة عميل',
  cash_movement: 'حركة نقدية',
};

const REFERENCE_CLASS_TO_TYPE: Record<string, string> = {
  Sale: 'sale',
  SalePaymentLine: 'sale_payment',
  Purchase: 'purchase',
  PurchasePaymentLine: 'purchase_payment',
  PurchaseReturn: 'refund',
  Expense: 'expense',
  ExpensePaymentLine: 'expense_payment',
  Refund: 'refund',
  RefundPaymentLine: 'refund_payment',
  SupplierPayment: 'supplier_payment',
  DriverSettlement: 'delivery_collection',
  Payment: 'payment_in',
  LayawayPayment: 'payment_in',
  Shift: 'shift_close_settlement',
  CashMovement: 'cash_movement',
};

const PAYMENT_METHOD_AR: Record<string, string> = {
  cash: 'نقدي',
  card: 'بطاقة بنكية',
  instapay: 'إنستا باي',
  electronic_wallet: 'محفظة إلكترونية',
  wallet: 'محفظة إلكترونية',
  vodafone_cash: 'محفظة إلكترونية',
  bank_transfer: 'تحويل بنكي',
  bank: 'تحويل بنكي',
  payment_gateway: 'بوابة دفع',
  credit_allocation: 'تخصيص رصيد دائن',
  other: 'أخرى',
};

export function vaultTypeLabel(type?: string | null): string {
  const raw = String(type ?? '').trim();
  if (!raw) return 'حركة مالية';
  const i18nKey = `vaults.type.${raw}`;
  if (i18n.exists(i18nKey)) {
    const translated = String(i18n.t(i18nKey));
    if (translated && translated !== i18nKey) return translated;
  }
  return VAULT_TYPE_FALLBACK_AR[raw] ?? raw;
}

export function paymentMethodLabel(method?: string | null): string {
  const raw = String(method ?? '').trim();
  if (!raw) return '';
  const i18nKey = `purchases.supplierStatement.method.${raw}`;
  if (i18n.exists(i18nKey)) {
    const translated = String(i18n.t(i18nKey));
    if (translated && translated !== i18nKey) return translated;
  }
  return PAYMENT_METHOD_AR[raw] ?? raw;
}

export function vaultReferenceTypeLabel(referenceType?: string | null): string {
  const raw = String(referenceType ?? '').trim();
  if (!raw) return '';
  const basename = raw.split(/[\\/]/).pop()?.split('.').pop() ?? '';
  const mapped = REFERENCE_CLASS_TO_TYPE[basename] ?? (VAULT_TYPE_FALLBACK_AR[basename] ? basename : null);
  if (mapped) return vaultTypeLabel(mapped);
  return basename || 'سجل مرتبط';
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function compactReferenceId(rawId: unknown): string {
  const s = String(rawId ?? '').trim();
  if (!s) return '';
  if (UUID_RE.test(s)) return s.slice(0, 8).toUpperCase();
  return s;
}

export function formatVaultReference(item: Record<string, unknown> | null | undefined): string {
  if (!item) return 'بدون مرجع';
  if (typeof item.reference_no === 'string' && item.reference_no.trim()) {
    const trimmedRef = item.reference_no.trim();
    return UUID_RE.test(trimmedRef) ? `\u2066#${trimmedRef.slice(0, 8).toUpperCase()}\u2069` : `\u2066${trimmedRef}\u2069`;
  }
  const ref = item.reference;
  if (typeof ref === 'string' && ref.trim()) {
    const trimmedRef = ref.trim();
    return UUID_RE.test(trimmedRef) ? `\u2066#${trimmedRef.slice(0, 8).toUpperCase()}\u2069` : `\u2066${trimmedRef}\u2069`;
  }
  if (ref && typeof ref === 'object') {
    const refObj = ref as Record<string, unknown>;
    const label =
      refObj.reference_no ??
      refObj.invoice_number ??
      refObj.code ??
      refObj.settlement_code ??
      refObj.label ??
      refObj.name;
    const typeText = vaultReferenceTypeLabel(String(refObj.type ?? item.reference_type ?? ''));
    const idText = compactReferenceId(refObj.id ?? item.reference_id);
    if (typeof label === 'string' && label.trim()) {
      const cleanLabel = UUID_RE.test(label.trim())
        ? `\u2066#${label.trim().slice(0, 8).toUpperCase()}\u2069`
        : `\u2066${label.trim()}\u2069`;
      return typeText ? `${typeText}\u200F · \u200F${cleanLabel}` : cleanLabel;
    }
    if (typeText && idText) {
      return `${typeText}\u200F · \u200F\u2066#${idText}\u2069`;
    }
    if (typeText) return typeText;
  }
  const refType = vaultReferenceTypeLabel(
    typeof item.reference_type === 'string' ? item.reference_type : null,
  );
  const refId = compactReferenceId(item.reference_id);
  if (refType && refId) {
    return `${refType}\u200F · \u200F\u2066#${refId}\u2069`;
  }
  if (refType) return refType;
  return 'بدون مرجع';
}

export function formatVaultNote(note?: unknown, type?: string | null): string | undefined {
  const raw = typeof note === 'string' ? note.trim() : '';
  if (!raw) return undefined;
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  if (!lang.startsWith('ar')) return raw;
  if (
    type === 'delivery_collection' &&
    (raw.includes('Delivery collection from driver') || raw.includes('تحصيل توصيل من مندوب'))
  ) {
    return 'تحصيل توصيل من مندوب';
  }
  return raw.replace(
    /\b(electronic_wallet|bank_transfer|payment_gateway|vodafone_cash|credit_allocation|instapay|wallet|cash|card|bank)\b/gi,
    (match) => PAYMENT_METHOD_AR[match.toLowerCase()] ?? match,
  );
}
