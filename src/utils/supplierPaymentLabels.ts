export type SupplierPaymentRow = {
  id?: string | number;
  payment_date?: string | null;
  payment_type?: string | null;
  payment_method?: string | null;
  amount?: number | string | null;
  notes?: string | null;
  reference_no?: string | null;
  purchase_id?: number | null;
  purchase?: { id?: number | string; invoice_number?: string | null } | null;
  vault?: { id?: string; name?: string | null } | null;
  financial_account?: { id?: string | number; name?: string | null } | null;
};

function resolvePurchaseId(payment: SupplierPaymentRow): number | null {
  const fromNested = payment.purchase?.id;
  if (fromNested != null) return Number(fromNested);
  if (payment.purchase_id != null) return Number(payment.purchase_id);
  return null;
}

export function supplierVoucherTypeLabel(payment: SupplierPaymentRow): string {
  const type = payment.payment_type ?? 'payment';
  if (type === 'credit_allocation') return 'استخدام رصيد دائن';
  if (type === 'balance_settlement') return 'تسوية رصيد المورد';
  if (type === 'payment' && resolvePurchaseId(payment) == null) return 'دفعة مورد على الحساب';
  return 'دفع من الخزنة';
}

export function supplierStatementMovementLabel(type: string | undefined): string {
  if (type === 'purchase') return 'فاتورة شراء';
  if (type === 'purchase_return') return 'مرتجع شراء';
  if (type === 'supplier_balance_settlement') return 'تسوية رصيد المورد';
  if (type === 'supplier_balance_settlement_reversal') return 'عكس تسوية رصيد المورد';
  if (type === 'supplier_credit_allocation') return 'استخدام رصيد دائن';
  if (type === 'supplier_credit_allocation_reversal') return 'عكس تخصيص رصيد دائن';
  if (type === 'supplier_purchase_payment') return 'دفع من الخزنة';
  if (type === 'supplier_on_account_payment') return 'دفعة مورد على الحساب';
  if (type === 'supplier_payment_reversal') return 'عكس دفعة مورد';
  if (type === 'purchase_payment') return 'دفعة شراء قديمة';
  if (type === 'purchase_payment_reversal') return 'عكس دفعة شراء';
  return type || '—';
}

export function purchaseStatusLabel(status?: string | null): string {
  switch (String(status ?? '')) {
    case 'completed':
    case 'posted':
      return 'مكتملة';
    case 'partially_returned':
      return 'مرتجع جزئي';
    case 'returned':
      return 'مرتجع بالكامل';
    case 'draft':
      return 'مسودة';
    case 'pending':
      return 'غير مسددة';
    case 'cancelled':
      return 'ملغاة';
    case 'paid':
      return 'مدفوعة';
    case 'partial':
    case 'partially_paid':
      return 'مدفوعة جزئياً';
    case 'unpaid':
      return 'غير مدفوعة';
    case 'credit':
      return 'رصيد دائن';
    default:
      return String(status || '—');
  }
}

export function resolvePurchaseDisplayBadge(purchase: Record<string, unknown>): {
  label: string;
  toneKey: string;
} {
  const rawStatus = String(purchase.status ?? '');
  if (rawStatus === 'cancelled') {
    return { label: 'ملغاة', toneKey: 'cancelled' };
  }
  const returnStatus = String(purchase.return_status ?? '');
  if (returnStatus === 'returned' || rawStatus === 'returned') {
    return { label: 'مرتجع بالكامل', toneKey: 'returned' };
  }

  let payStatus = String(purchase.payment_status ?? '');
  if (!payStatus) {
    const total = Number(purchase.total ?? purchase.subtotal ?? 0);
    const returnsSum = Number(purchase.completed_returns_sum ?? 0);
    const netPayable = Math.max(0, total - returnsSum);
    const paid = Number(purchase.paid ?? 0);
    if (paid > netPayable + 0.01 && total > 0) payStatus = 'credit';
    else if (netPayable > 0 && paid >= netPayable - 0.01) payStatus = 'paid';
    else if (paid > 0.01) payStatus = 'partial';
    else payStatus = 'unpaid';
  }

  const baseLabel = purchaseStatusLabel(payStatus);
  const toneKey = payStatus === 'credit' ? 'info' : payStatus;
  if (returnStatus === 'partially_returned' || rawStatus === 'partially_returned') {
    return { label: `${baseLabel} · مرتجع جزئي`, toneKey };
  }
  return { label: baseLabel, toneKey };
}

export function supplierPaymentMethodLabel(method?: string | null): string {
  switch (String(method ?? '')) {
    case 'cash':
      return 'نقدي';
    case 'bank_transfer':
      return 'تحويل بنكي';
    case 'card':
      return 'بطاقة';
    case 'electronic_wallet':
    case 'wallet':
      return 'محفظة إلكترونية';
    case 'instapay':
      return 'إنستا باي';
    case 'payment_gateway':
      return 'بوابة دفع';
    case 'other':
      return 'أخرى';
    default:
      return String(method || '—');
  }
}

export function statementPaymentTypeLabel(payment: SupplierPaymentRow): string {
  if (payment.payment_type === 'balance_settlement') return 'تسوية رصيد المورد';
  if (payment.payment_type === 'credit_allocation') return 'استخدام رصيد دائن';
  if (payment.purchase_id || payment.purchase?.id) return 'دفع من الخزنة';
  return 'دفعة مورد على الحساب';
}
