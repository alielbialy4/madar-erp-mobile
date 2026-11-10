import type { PendingTakeawayDraftItem, PendingTakeawaySale } from '@/api/pendingTakeaway';
import { cartLineKey, type CartLine } from '@/utils/cartLine';
import type { Coupon, Customer } from '@/types/api';
import { cartLineGross, lineUnitPriceWithOptions } from '@/utils/cartPricing';

export const PENDING_TAKEAWAY_CHANNEL_BLOCKED_AR =
  'لا يمكن استخدام قنوات البيع مع طلبات التيك أواي المعلقة. أكمل الطلب كبيع مباشر أو ابدأ طلب قناة جديدًا.';

function cartAmount(lines: CartLine[]) {
  const subtotal = lines.reduce((sum, line) => sum + cartLineGross(line), 0);
  const discount = lines.reduce((sum, line) => sum + (line.discount || 0), 0);
  return { subtotal, discount, total: Math.max(0, subtotal - discount) };
}

export function buildPendingTakeawayDraftFromCart(params: {
  cart: CartLine[];
  customer: Customer | null;
  manualDiscount: number;
  appliedCoupon: { coupon: Coupon; discount: number } | null;
  promotionDiscount?: number;
  tax?: number;
  serviceCharge?: number;
  notes?: string | null;
  clientUuid: string;
  clientOpId?: string | null;
}): {
  payload: {
    client_uuid: string;
    client_op_id: string | null;
    items: PendingTakeawayDraftItem[];
    subtotal: number;
    tax: number;
    discount: number;
    promotion_discount: number;
    coupon_id: string | null;
    coupon_discount: number;
    service_charge: number;
    total: number;
    customer_id: number | null;
    notes: string | null;
  };
} {
  const amount = cartAmount(params.cart);
  const promo = Math.max(0, params.promotionDiscount ?? 0);
  const manual = Math.min(Math.max(0, params.manualDiscount), Math.max(0, amount.total - promo));
  const couponDisc = Math.max(0, params.appliedCoupon?.discount ?? 0);
  const tax = Math.max(0, params.tax ?? 0);
  const serviceCharge = Math.max(0, params.serviceCharge ?? 0);
  const afterDiscount = Math.max(0, amount.total - promo - manual - couponDisc);
  const total = Math.round((afterDiscount + tax + serviceCharge) * 100) / 100;

  const items: PendingTakeawayDraftItem[] = params.cart.map((line) => ({
    product_id: line.product_id,
    quantity: line.quantity,
    unit_price: lineUnitPriceWithOptions(line),
    discount: line.discount ?? 0,
    unit_id: line.unit_id ?? null,
    variant_id: line.variant_id ?? null,
    notes: line.notes ?? null,
    client_cart_line_id: cartLineKey(line),
    selected_options: line.selected_options?.map((group) => ({
      product_option_group_id: Number(group.product_option_group_id),
      option_ids: (group.options ?? [])
        .map((opt) => Number(opt.product_option_id))
        .filter((id) => Number.isFinite(id) && id > 0),
    })),
  }));

  return {
    payload: {
      client_uuid: params.clientUuid,
      client_op_id: params.clientOpId ?? null,
      items,
      subtotal: amount.subtotal,
      tax,
      discount: manual + couponDisc + promo,
      promotion_discount: promo,
      coupon_id: params.appliedCoupon?.coupon.id ?? null,
      coupon_discount: couponDisc,
      service_charge: serviceCharge,
      total,
      customer_id: params.customer?.id ?? null,
      notes: params.notes ?? null,
    },
  };
}

export function pendingTakeawaySaleToCart(sale: PendingTakeawaySale): {
  lines: CartLine[];
  customer: Customer | null;
  manualDiscount: number;
  notes: string;
} {
  const rawItems = Array.isArray(sale.items) ? sale.items : [];
  const lines: CartLine[] = rawItems.map((raw) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const product = (item.product as { name?: string } | undefined) ?? undefined;
    return {
      product_id: Number(item.product_id),
      product_name: String(product?.name ?? item.product_name ?? `منتج #${item.product_id}`),
      quantity: Number(item.quantity) || 1,
      unit_price: Number(item.unit_price) || 0,
      discount: Number(item.discount) || 0,
      unit_id: item.unit_id != null ? Number(item.unit_id) : null,
      variant_id: item.variant_id != null ? String(item.variant_id) : null,
      variant_name: item.variant_name != null ? String(item.variant_name) : null,
      notes: item.notes != null ? String(item.notes) : undefined,
      selected_options: item.selected_options as CartLine['selected_options'],
    };
  });

  const metaDiscount = Number((sale as { cart_discount?: unknown }).cart_discount);
  const aggregateDiscount = Number(sale.discount ?? 0) || 0;
  const promotionDiscount = Number((sale as { promotion_discount?: unknown }).promotion_discount) || 0;
  const couponDiscount = Number((sale as { coupon_discount?: unknown }).coupon_discount) || 0;
  const manualDiscount = Number.isFinite(metaDiscount)
    ? Math.max(0, metaDiscount)
    : Math.max(0, aggregateDiscount - promotionDiscount - couponDiscount);

  const customerRaw = sale.customer;
  const customer: Customer | null =
    customerRaw && customerRaw.id != null
      ? { id: Number(customerRaw.id), name: String(customerRaw.name ?? 'عميل'), phone: customerRaw.phone ?? null }
      : null;

  return {
    lines,
    customer,
    manualDiscount,
    notes: typeof sale.notes === 'string' ? sale.notes : '',
  };
}

/** Sanity helper used by specs: cart line gross before server round-trip. */
export function pendingTakeawayLineGross(line: CartLine): number {
  return Math.max(0, line.quantity * lineUnitPriceWithOptions(line) - (line.discount ?? 0));
}
