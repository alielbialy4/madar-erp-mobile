import type { KitchenTicketItem, KitchenTicketPayload } from '@/types/printing';
import { getOrderTypePrintLabel, kitchenPrintLabels } from '@/constants/printLabels';

export function resolveKitchenOrderRef(payload: KitchenTicketPayload): string {
  if (payload.print_sequence != null && String(payload.print_sequence).trim() !== '') {
    return String(payload.print_sequence).trim();
  }
  return payload.order_label?.trim() ?? '';
}

export function resolveKitchenPurposeBanner(payload: KitchenTicketPayload): string | null {
  if (payload.ticket_purpose === 'cancel') return kitchenPrintLabels.cancelled;
  if (payload.ticket_purpose === 'add_items') return kitchenPrintLabels.addItems;
  if (payload.is_reprint) return kitchenPrintLabels.reprint;
  return null;
}

export function resolveKitchenOrderType(payload: KitchenTicketPayload): string {
  const localized = getOrderTypePrintLabel(payload.order_type);
  if (localized) return localized;
  if (payload.table_name?.trim()) return getOrderTypePrintLabel('dine_in');
  return getOrderTypePrintLabel('takeaway');
}

/**
 * Resolve display modifier lines for a kitchen ticket item.
 * Prefers structured `item.options` when present so overlapping `modifiers` + `options`
 * arrays never duplicate the same modifier on paper (DEF-PRINT-004), while preserving
 * genuine repeated modifier entries within `options` or `modifiers`.
 */
export function resolveKitchenItemModifierLines(item: KitchenTicketItem): string[] {
  const fromOptions: string[] = [];
  if (item.options?.length) {
    for (const group of item.options) {
      const groupTitle = group.group_title?.trim() ?? '';
      for (const opt of group.options ?? []) {
        const optName = opt.name?.trim() ?? '';
        if (!optName) continue;
        fromOptions.push(groupTitle ? `${groupTitle}: ${optName}` : optName);
      }
    }
  }
  if (fromOptions.length > 0) {
    return fromOptions;
  }
  return (item.modifiers ?? [])
    .map((m) => m.trim())
    .filter(Boolean);
}
