import { asText, dateText, money, numberText } from './format';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral' | 'default' | 'info';

export function giftCardStatusLabel(status: unknown): string {
  switch (String(status ?? '')) {
    case 'active':
      return 'نشطة';
    case 'partially_used':
      return 'مستخدمة جزئياً';
    case 'used':
      return 'مستخدمة بالكامل';
    case 'expired':
      return 'منتهية الصلاحية';
    case 'cancelled':
      return 'ملغاة';
    default:
      return asText(status);
  }
}

export function giftCardStatusTone(status: unknown): BadgeTone {
  switch (String(status ?? '')) {
    case 'active':
      return 'success';
    case 'partially_used':
      return 'warning';
    case 'used':
      return 'info';
    case 'expired':
    case 'cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function extractCalendarDate(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  return match ? match[1]! : raw;
}

export function promotionSummarySubtitle(item: Record<string, unknown>): string {
  const type = String(item.type ?? '');
  const reward = item.reward_value;
  const typeLabel =
    type === 'bogo'
      ? 'اشترِ واحصل'
      : type === 'percentage_discount'
        ? `نسبة ${numberText(reward ?? 0)}%`
        : `خصم ${money(reward ?? 0)}`;
  const start = extractCalendarDate(item.start_date);
  return start ? `${typeLabel} • ${dateText(start)}` : typeLabel;
}
