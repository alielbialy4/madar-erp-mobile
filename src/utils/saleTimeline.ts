export type SaleTimelineEvent = Record<string, unknown>;

const TIMELINE_EVENT_LABELS: Record<string, string> = {
  sale_created: 'تم إنشاء الفاتورة',
  sale_completed: 'تم إتمام البيع',
  sale_settled: 'تم تحصيل الفاتورة',
  sale_cancelled: 'تم إلغاء الفاتورة',
  return_created: 'تم تسجيل مرتجع',
  refund_created: 'تم تسجيل استرداد',
  refund_cancelled: 'تم إلغاء المرتجع',
  payment_received: 'تم استلام دفعة',
};

export function saleTimelineEventLabel(event: SaleTimelineEvent): string {
  const title = typeof event.title === 'string' ? event.title.trim() : '';
  if (title) return title;
  const raw = String(event.event_type ?? event.type ?? '').trim();
  if (!raw) return 'حدث بيع';
  return TIMELINE_EVENT_LABELS[raw.toLowerCase()] ?? raw;
}

export function saleTimelineEvents(value: unknown): SaleTimelineEvent[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const events = (value as { events?: unknown }).events;
  return Array.isArray(events) ? events.filter((event): event is SaleTimelineEvent => Boolean(event) && typeof event === 'object') : [];
}
