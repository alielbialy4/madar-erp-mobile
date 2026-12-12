const INVENTORY_STATUS_LABELS: Record<string, string> = {
  draft: 'مسودة',
  pending: 'قيد المراجعة',
  submitted: 'مُرسَل',
  approved: 'موافق عليه',
  rejected: 'مرفوض',
  completed: 'مكتمل',
  partially_completed: 'مكتمل جزئيًا',
  cancelled: 'ملغى',
  canceled: 'ملغى',
  in_transit: 'قيد النقل',
  posted: 'مُرحّل',
  fulfilled: 'منفّذ',
  near_expiry: 'قريب الانتهاء',
  expired: 'منتهي الصلاحية',
  valid: 'صالح',
  active: 'نشط',
  inactive: 'غير نشط',
};

export function inventoryStatusLabel(value: unknown, fallback = '—'): string {
  const raw = String(value ?? '').trim();
  if (!raw) return fallback;
  return INVENTORY_STATUS_LABELS[raw.toLowerCase()] ?? raw;
}

const UUID_V7_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function inventoryDocumentReference(
  row: Record<string, unknown>,
  fallback: string,
): string {
  const explicit = String(
    row.reference_no ?? row.code ?? row.count_number ?? row.session_code ?? row.name ?? '',
  ).trim();
  if (explicit) return explicit;

  const id = String(row.id ?? '').trim();
  if (!id) return fallback;

  const compactId = UUID_V7_RE.test(id)
    ? id.slice(-8)
    : id.includes('-')
      ? id.slice(0, 8)
      : id;
  return `${fallback} \u2066#${compactId.toUpperCase()}\u2069`;
}
