import type { PendingTakeawayDraftPayload, PendingTakeawaySale } from '@/api/pendingTakeaway';
import { cartLineKey, type CartLine } from '@/utils/cartLine';
import { lineUnitPriceWithOptions } from '@/utils/cartPricing';

function parseOptInFlag(value: unknown): boolean {
  if (value === true || value === 1 || value === '1') return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === 'on' || normalized === 'yes';
  }
  return false;
}

export function isUnpaidTakeawayKitchenEnabled(
  settings: Record<string, unknown> | null | undefined,
): boolean {
  if (!settings) return false;
  return (
    parseOptInFlag(settings.enable_kitchen_print) &&
    parseOptInFlag(settings.allow_unpaid_takeaway_kitchen_print)
  );
}

export function pendingTakeawayItemCount(sale: Record<string, unknown> | null | undefined): number {
  const items = Array.isArray(sale?.items) ? sale.items : [];
  return items.reduce((sum, item) => sum + Math.max(0, Number((item as Record<string, unknown>)?.quantity ?? 0) || 0), 0);
}

export function buildPendingTakeawayDraft(params: {
  lines: CartLine[];
  subtotal: number;
  tax: number;
  invoiceDiscount: number;
  promotionDiscount: number;
  couponDiscount: number;
  couponId?: string | null;
  serviceCharge: number;
  total: number;
  customerId?: number | null;
  notes?: string | null;
  expectedSaleUpdatedAt?: string | null;
  expectedCartRevision?: number | null;
  clientUuid?: string;
  clientOpId?: string | null;
  posRegisterId?: string | null;
  registerSessionId?: string | null;
  shiftId?: string | null;
}): PendingTakeawayDraftPayload {
  return {
    client_uuid: params.clientUuid,
    client_op_id: params.clientOpId ?? null,
    expected_sale_updated_at: params.expectedSaleUpdatedAt ?? null,
    expected_cart_revision: params.expectedCartRevision ?? null,
    price_defining_options_version: 1,
    items: params.lines.map((line) => ({
      product_id: line.product_id,
      quantity: line.quantity,
      unit_id: line.unit_id ?? null,
      unit_price: lineUnitPriceWithOptions(line),
      discount: line.discount || 0,
      variant_id: line.variant_id ?? null,
      client_cart_line_id: cartLineKey(line),
      notes: line.notes?.trim() ? line.notes.trim() : null,
      selected_options: line.selected_options?.map((g) => ({
        product_option_group_id: g.product_option_group_id,
        option_ids: g.options.map((o) => o.product_option_id),
      })),
    })),
    subtotal: params.subtotal,
    tax: params.tax,
    discount: params.invoiceDiscount,
    promotion_discount: params.promotionDiscount,
    coupon_id: params.couponId ?? null,
    coupon_discount: params.couponDiscount,
    service_charge: params.serviceCharge,
    total: params.total,
    customer_id: params.customerId ?? null,
    notes: params.notes?.trim() ? params.notes.trim() : null,
    pos_register_id: params.posRegisterId ?? null,
    register_session_id: params.registerSessionId ?? null,
    shift_id: params.shiftId ?? null,
    sale_date: new Date().toISOString(),
  };
}

export function pendingTakeawayOrderRef(sale: PendingTakeawaySale): string {
  if (sale.invoice_number) return String(sale.invoice_number);
  if (sale.print_sequence != null && String(sale.print_sequence).trim() !== '') {
    return `#${sale.print_sequence}`;
  }
  return `#${sale.id ?? '—'}`;
}
