import { posAPI } from '@/api/pos';
import { resolveReceiptProfile } from '@/services/printing/branchPrintBinding';
import { printEngine } from '@/services/printing/printEngine';
import { mapSalePrintResponseToPayload } from '@/services/printing/receiptMappers';
import type { ReceiptPrintPayload } from '@/types/printing';
import { extractData } from '@/utils/data';

export type SalePrintOptions = {
  isReprint?: boolean;
  documentTitle?: string;
  showBarcode?: boolean;
  asRefund?: boolean;
  mode?: 'original' | 'return' | 'current';
  refundId?: number;
};

export async function loadSaleReceiptPreviewPayload(
  saleId: number,
  options?: SalePrintOptions,
): Promise<{ ok: true; payload: ReceiptPrintPayload; serverProfileId: string | null } | { ok: false; message: string }> {
  try {
    const params: Record<string, string | number> = {};
    const mode = options?.mode ?? (options?.asRefund ? 'return' : 'original');
    params.mode = mode;
    if (options?.refundId != null) params.refund_id = options.refundId;

    const query = new URLSearchParams(
      Object.entries(params).map(([k, v]) => [k, String(v)]),
    ).toString();
    const path = `/pos/sales/${saleId}/print${query ? `?${query}` : ''}`;

    const res = await posAPI.printSaleRaw(path) as import('@/types/api').ApiEnvelope<{
      sale?: Record<string, unknown>;
      store?: Record<string, unknown>;
      receipt?: Record<string, unknown>;
    }>;
    const data = extractData(res);
    if (!data?.sale || !data?.store) {
      return { ok: false, message: 'تعذر تحميل بيانات الفاتورة للطباعة' };
    }
    const catalogSettings = data.store as Record<string, unknown>;
    const serverProfileId = String(catalogSettings.customer_printer_profile_id ?? '') || null;
    const payload = mapSalePrintResponseToPayload(data.sale, data.store, {
      isReprint: options?.isReprint ?? true,
      documentTitle: options?.documentTitle,
      showBarcode: options?.showBarcode,
      receipt: (data.receipt as any) ?? null,
    });
    return { ok: true, payload, serverProfileId };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'تعذر تحميل بيانات الإيصال' };
  }
}

export async function printSaleReceiptLocal(
  saleId: number,
  branchId: string,
  options?: SalePrintOptions,
): Promise<{ ok: boolean; message: string; payload?: ReceiptPrintPayload }> {
  try {
    const mode = options?.mode ?? (options?.asRefund ? 'return' : 'original');
    const loaded = await loadSaleReceiptPreviewPayload(saleId, options);
    if (!loaded.ok) {
      return loaded;
    }
    const profile = await resolveReceiptProfile(branchId, loaded.serverProfileId);
    if (!profile) {
      return {
        ok: false,
        message: 'لم تُحدَّد طابعة إيصال على هذا الجهاز — تم فتح معاينة الإيصال.',
        payload: loaded.payload,
      };
    }
    const job = mode === 'return' || options?.asRefund
      ? await printEngine.printRefundReceipt(loaded.payload, profile)
      : await printEngine.printReceipt(loaded.payload, profile);
    if (job.status === 'printed') {
      return { ok: true, message: 'تم إرسال الفاتورة للطابعة', payload: loaded.payload };
    }
    return {
      ok: false,
      message: job.error_message ?? 'فشلت الطباعة — راجع قائمة انتظار الطباعة',
      payload: loaded.payload,
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'فشلت الطباعة' };
  }
}
