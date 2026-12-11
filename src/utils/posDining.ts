import type { TableOrderDraftPayload } from '@/api/dining';
import type { CartLineSelectedOption, SalePayload } from '@/types/api';
import { cartLineKey, type CartLine } from '@/utils/cartLine';
import { lineUnitPriceWithOptions } from '@/utils/cartPricing';

export type PosDiningTableSelection = {
  id: string;
  name?: string | null;
  number?: string | null;
  hallName?: string | null;
  activeOrderId?: number | string | null;
  printSequence?: number | string | null;
  invoiceNumber?: string | null;
  /** ISO timestamp from last successful server sync (optimistic locking). */
  saleUpdatedAt?: string | null;
  /** Monotonic table draft generation from Backend `table_draft_generation` / `draft_generation`. */
  draftGeneration?: number | null;
  /** Monotonic sale cart revision from Backend `sale.cart_revision`. */
  cartRevision?: number | null;
};

export type BuildTableDraftInput = {
  cart: CartLine[];
  table: PosDiningTableSelection;
  subtotal: number;
  tax: number;
  invoiceDiscount: number;
  promotionDiscount: number;
  couponId?: string | null;
  couponDiscount: number;
  serviceCharge: number;
  total: number;
  customerId?: number | null;
  notes?: string | null;
  allowDiscount?: boolean;
};

function cartLineUid(line: Pick<CartLine, 'product_id' | 'variant_id' | 'unit_id' | 'selected_options'>): string {
  return cartLineKey(line);
}

export function saleToCartLines(sale: Record<string, unknown> | null | undefined): CartLine[] {
  const items = Array.isArray(sale?.items) ? sale.items : [];
  return items.map((rawItem) => {
    const item = rawItem as Record<string, unknown>;
    const product = item.product as Record<string, unknown> | undefined;
    const variant = item.variant as Record<string, unknown> | undefined;
    const selectedOptions = mapSaleOptions(item.options);
    const optionExtras = (selectedOptions ?? []).reduce((sum, group) => {
      if (group.price_behavior === 'defines_base_price') return sum;
      return sum + group.options.reduce((groupSum, option) => {
        const applied = option.applied_price == null ? Number(option.option_price ?? 0) : Number(option.applied_price);
        return groupSum + (Number.isFinite(applied) ? applied : 0);
      }, 0);
    }, 0);
    const normalizedOptions = selectedOptions?.map((group) => group.price_behavior === 'defines_base_price'
      ? { ...group, options: group.options.map((option) => ({ ...option, option_price: 0 })) }
      : group);

    const productUnits = Array.isArray(product?.units) ? (product.units as Record<string, unknown>[]) : [];
    const matchedUnit = item.unit_id != null
      ? productUnits.find((u) => Number(u.id) === Number(item.unit_id))
      : undefined;
    const itemUnit = item.unit as Record<string, unknown> | undefined;

    const line: CartLine = {
      product_id: Number(item.product_id),
      product_name: String(product?.name ?? ''),
      quantity: Number(item.quantity ?? 0),
      // Saved sale unit_price already includes selected options. Put the
      // add-on snapshot back into CartLine's separate option-price component.
      unit_price: Math.max(0, Number(item.unit_price ?? 0) - optionExtras),
      discount: Number(item.discount ?? 0),
      unit_id: item.unit_id != null ? Number(item.unit_id) : null,
      unit_name: itemUnit?.name != null
        ? String(itemUnit.name)
        : matchedUnit?.name != null
          ? String(matchedUnit.name)
          : null,
      variant_id: item.variant_id != null ? String(item.variant_id) : null,
      variant_name: variant?.name != null ? String(variant.name) : null,
      notes: typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim() : undefined,
      selected_options: normalizedOptions,
    };

    return line;
  });
}

function mapSaleOptions(raw: unknown): CartLineSelectedOption[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw.map((groupRaw) => {
    const group = groupRaw as Record<string, unknown>;
    if (Array.isArray(group.options)) {
      return {
        ...group,
        price_behavior: (group.price_behavior as CartLineSelectedOption['price_behavior']) ?? 'additive',
      } as unknown as CartLineSelectedOption;
    }
    return {
      product_option_group_id: Number(group.product_option_group_id),
      group_title: String(group.product_option_group_title ?? ''),
      pricing_type: (group.pricing_type as CartLineSelectedOption['pricing_type']) ?? 'per_option',
      price_behavior: (group.price_behavior as CartLineSelectedOption['price_behavior']) ?? 'additive',
      options: [
        {
          product_option_id: Number(group.product_option_id),
          name: String(group.product_option_name ?? ''),
          option_price: Number(group.option_price ?? group.applied_price ?? 0),
          applied_price: Number(group.applied_price ?? 0),
        },
      ],
    };
  });
}

export function diningTableDisplayName(table: Pick<PosDiningTableSelection, 'id' | 'name' | 'number'>): string {
  if (table.name?.trim()) return table.name.trim();
  if (table.number != null && String(table.number).trim()) return `طاولة ${table.number}`;
  return `طاولة ${table.id}`;
}

export { cartLineUid };

export function saleItemsFromCart(cart: CartLine[]): SalePayload['items'] {
  return cart.map((line) => ({
    product_id: line.product_id,
    quantity: line.quantity,
    unit_price: lineUnitPriceWithOptions(line),
    discount: line.discount,
    unit_id: line.unit_id ?? null,
    variant_id: line.variant_id ?? null,
    selected_options: line.selected_options?.map((group) => ({
      product_option_group_id: group.product_option_group_id,
      option_ids: group.options.map((option) => option.product_option_id),
    })),
  }));
}

export function buildTableOrderDraftPayload(input: BuildTableDraftInput): TableOrderDraftPayload {
  const allowDiscount = input.allowDiscount !== false;
  const rawOrderId = input.table.activeOrderId;
  const resolvedOrderId =
    rawOrderId != null && Number.isFinite(Number(rawOrderId)) && Number(rawOrderId) > 0
      ? Math.trunc(Number(rawOrderId))
      : null;
  const expectedTableGeneration =
    typeof input.table.draftGeneration === 'number' && Number.isFinite(input.table.draftGeneration)
      ? Math.trunc(input.table.draftGeneration)
      : null;
  const expectedCartRevision =
    resolvedOrderId != null &&
    typeof input.table.cartRevision === 'number' &&
    Number.isFinite(input.table.cartRevision)
      ? Math.trunc(input.table.cartRevision)
      : null;
  return {
    price_defining_options_version: 1,
    expected_order_id: resolvedOrderId,
    expected_table_generation: expectedTableGeneration,
    expected_cart_revision: expectedCartRevision,
    expected_sale_updated_at: resolvedOrderId != null ? input.table.saleUpdatedAt ?? null : null,
    items: input.cart.map((line) => ({
      product_id: line.product_id,
      quantity: line.quantity,
      unit_id: line.unit_id ?? null,
      unit_price: lineUnitPriceWithOptions(line),
      discount: allowDiscount ? line.discount || 0 : 0,
      variant_id: line.variant_id ?? null,
      notes: line.notes?.trim() ? line.notes.trim() : undefined,
      selected_options: line.selected_options?.map((group) => ({
        product_option_group_id: group.product_option_group_id,
        option_ids: group.options.map((option) => option.product_option_id),
      })),
      client_cart_line_id: cartLineUid(line),
    })),
    subtotal: input.subtotal,
    tax: input.tax,
    discount: input.invoiceDiscount,
    promotion_discount: input.promotionDiscount,
    coupon_id: input.couponId ?? null,
    coupon_discount: input.couponDiscount,
    service_charge: input.serviceCharge,
    total: input.total,
    customer_id: input.customerId ?? null,
    notes: input.notes ?? null,
  };
}

export function cartContextFromSale(sale: Record<string, unknown>): {
  lines: CartLine[];
  cartDiscount: number;
  customer: import('@/types/api').Customer | null;
  appliedCoupon: { coupon: import('@/types/api').Coupon; discount: number } | null;
} {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const manualDiscount = Number(sale.discount ?? 0);
  const promotionDiscount = Number(sale.promotion_discount ?? 0);
  const couponDiscount = Number(sale.coupon_discount ?? 0);
  const cartDiscount = Math.max(0, manualDiscount - promotionDiscount - couponDiscount);

  let appliedCoupon: { coupon: import('@/types/api').Coupon; discount: number } | null = null;
  if (sale.coupon_id) {
    appliedCoupon = {
      coupon: {
        id: String(sale.coupon_id),
        code: typeof sale.coupon_code === 'string' ? sale.coupon_code : '',
      } as import('@/types/api').Coupon,
      discount: couponDiscount,
    };
  }

  return {
    lines: items.length > 0 ? saleToCartLines(sale) : [],
    cartDiscount,
    customer: (sale.customer as import('@/types/api').Customer | null) ?? null,
    appliedCoupon,
  };
}

export function saleMetaFromServer(
  sale: Record<string, unknown> | null | undefined,
  tableDraftGeneration?: number | null,
): Partial<PosDiningTableSelection> {
  const draftGenPatch =
    typeof tableDraftGeneration === 'number' && Number.isFinite(tableDraftGeneration)
      ? { draftGeneration: Math.trunc(tableDraftGeneration) }
      : {};
  if (!sale) return draftGenPatch;
  const rawRevision = sale.cart_revision;
  const cartRevision =
    typeof rawRevision === 'number' && Number.isFinite(rawRevision)
      ? Math.trunc(rawRevision)
      : rawRevision != null && Number.isFinite(Number(rawRevision))
        ? Math.trunc(Number(rawRevision))
        : null;
  return {
    activeOrderId: sale.id as number | string | null,
    printSequence: (sale.print_sequence as number | string | null) ?? null,
    invoiceNumber: sale.invoice_number != null ? String(sale.invoice_number) : null,
    saleUpdatedAt: typeof sale.updated_at === 'string' ? sale.updated_at : null,
    cartRevision,
    ...draftGenPatch,
  };
}
