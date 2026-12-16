/** Mirror web `kitchenWorkflowStatus` for lane/bulk filtering. */
export function kitchenWorkflowStatus(order: {
  kitchen_status?: string | null;
  status?: string | null;
}): string {
  const raw = String(order.kitchen_status ?? order.status ?? 'pending').toLowerCase();
  if (raw === 'completed') return 'served';
  if (['pending', 'preparing', 'ready', 'served'].includes(raw)) return raw;
  return 'pending';
}

const KITCHEN_STATUS_LABELS: Record<string, string> = {
  pending: 'قيد الانتظار',
  queued: 'قيد الانتظار',
  preparing: 'قيد التحضير',
  ready: 'جاهز للتقديم',
  served: 'تم التقديم',
  completed: 'تم التقديم',
  cancelled: 'ملغى',
};

const KITCHEN_ORDER_TYPE_LABELS: Record<string, string> = {
  dine_in: 'صالة',
  takeaway: 'تيك أواي',
  pickup: 'استلام',
  delivery: 'توصيل',
};

export function kitchenStatusLabel(status?: string | null): string {
  const normalized = String(status ?? '').trim().toLowerCase();
  if (!normalized) return '—';
  return KITCHEN_STATUS_LABELS[normalized] ?? String(status);
}

export function kitchenOrderTypeLabel(orderType?: string | null): string {
  const normalized = String(orderType ?? '').trim().toLowerCase();
  if (!normalized) return '—';
  return KITCHEN_ORDER_TYPE_LABELS[normalized] ?? String(orderType);
}
