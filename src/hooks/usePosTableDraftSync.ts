import { diningAPI } from '@/api/dining';
import type { Coupon } from '@/types/api';
import type { CartLine } from '@/store/posStore';
import {
  buildTableOrderDraftPayload,
  cartContextFromSale,
  saleMetaFromServer,
  type PosDiningTableSelection,
} from '@/utils/posDining';
import {
  getTableOrderConflictGeneration,
  getTableOrderConflictSale,
  isTableOrderConflictError,
  normalizeApiError,
} from '@/utils/errors';

type CheckoutTotalsSlice = {
  gross: number;
  tax: number;
  invoiceDiscount: number;
  promotionDiscount: number;
  couponDiscount: number;
  serviceCharge: number;
  total: number;
};

export type SyncTableDraftParams = {
  table: PosDiningTableSelection;
  cart: CartLine[];
  checkoutTotals: CheckoutTotalsSlice;
  effectiveTotal: number;
  selectedCustomerId?: number | null;
  notes: string;
  allowCoupons: boolean;
  allowManualDiscount: boolean;
  appliedCoupon: { coupon: Coupon; discount: number } | null;
  updateTableMeta: (patch: Partial<PosDiningTableSelection>) => void;
  restoreCartContext: (snapshot: {
    lines: CartLine[];
    cartDiscount: number;
    customer: import('@/types/api').Customer | null;
    appliedCoupon: { coupon: Coupon; discount: number } | null;
  }) => void;
};

export type SyncTableDraftResult =
  | { ok: true; activeOrderId?: number | string | null }
  | { ok: false; message: string };

function extractResponseGeneration(response: unknown): number | null {
  const raw = (response as { table_draft_generation?: unknown } | null)?.table_draft_generation;
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.trunc(raw) : null;
}

/** Explicit draft sync before checkout/settle — mirrors front syncCurrentTableReservations. */
export async function syncPosTableDraftBeforeCheckout(
  params: SyncTableDraftParams,
): Promise<SyncTableDraftResult> {
  const { table } = params;
  if (!table.id) return { ok: true, activeOrderId: table.activeOrderId ?? null };
  if (params.cart.length === 0 && !table.activeOrderId) return { ok: true, activeOrderId: null };

  const payload = buildTableOrderDraftPayload({
    cart: params.cart,
    table,
    subtotal: params.checkoutTotals.gross,
    tax: params.checkoutTotals.tax,
    invoiceDiscount: params.checkoutTotals.invoiceDiscount,
    promotionDiscount: params.checkoutTotals.promotionDiscount,
    couponId: params.allowCoupons ? params.appliedCoupon?.coupon?.id ?? null : null,
    couponDiscount: params.checkoutTotals.couponDiscount,
    serviceCharge: params.checkoutTotals.serviceCharge,
    total: params.effectiveTotal,
    customerId: params.selectedCustomerId ?? null,
    notes: params.notes.trim() || null,
    allowDiscount: params.allowManualDiscount,
  });

  try {
    const response = await diningAPI.syncOrderDraft(table.id, payload);
    const data = response.data as Record<string, unknown> | undefined;
    const draftGen = extractResponseGeneration(response);
    if (data) {
      const meta = saleMetaFromServer(data, draftGen);
      params.updateTableMeta(meta);
      return { ok: true, activeOrderId: meta.activeOrderId ?? (data.id as number | string | null) };
    }
    if (draftGen !== null) {
      params.updateTableMeta({ draftGeneration: draftGen });
    }
    return { ok: true, activeOrderId: table.activeOrderId ?? null };
  } catch (err) {
    if (isTableOrderConflictError(err)) {
      const sale = getTableOrderConflictSale(err);
      const conflictGen = getTableOrderConflictGeneration(err);
      if (sale || conflictGen !== null) {
        if (sale) {
          params.restoreCartContext(cartContextFromSale(sale));
        }
        const meta = saleMetaFromServer(sale, conflictGen);
        params.updateTableMeta(meta);
        const retryOrderId =
          sale?.id != null && Number.isFinite(Number(sale.id)) ? Math.trunc(Number(sale.id)) : null;
        const retryPayload: import('@/api/dining').TableOrderDraftPayload = {
          ...payload,
          expected_order_id: retryOrderId,
          expected_table_generation: conflictGen ?? payload.expected_table_generation ?? null,
          expected_cart_revision:
            retryOrderId != null && meta.cartRevision != null ? meta.cartRevision : null,
          expected_sale_updated_at:
            retryOrderId != null && typeof sale?.updated_at === 'string'
              ? sale.updated_at
              : null,
        };
        try {
          const retry = await diningAPI.syncOrderDraft(table.id, retryPayload);
          const retryData = retry.data as Record<string, unknown> | undefined;
          const retryGen = extractResponseGeneration(retry);
          if (retryData) {
            const nextMeta = saleMetaFromServer(retryData, retryGen);
            params.updateTableMeta(nextMeta);
            return {
              ok: true,
              activeOrderId: nextMeta.activeOrderId ?? (retryData.id as number | string | null),
            };
          }
          if (retryGen !== null) {
            params.updateTableMeta({ draftGeneration: retryGen });
          }
          return { ok: true, activeOrderId: retryOrderId };
        } catch (retryErr) {
          return { ok: false, message: normalizeApiError(retryErr).message };
        }
      }
    }
    return { ok: false, message: normalizeApiError(err).message };
  }
}

/** Fallback when activeOrderId missing before settle — mirrors front getActiveOrder. */
export async function resolveActiveTableOrderId(tableId: string): Promise<number | string | null> {
  try {
    const response = await diningAPI.getActiveOrder(tableId);
    const data = response.data as Record<string, unknown> | undefined;
    return data?.id != null ? (data.id as number | string) : null;
  } catch {
    return null;
  }
}
