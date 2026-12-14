import { diningAPI } from '@/api/dining';
import { createUuid } from '@/utils/uuid';
import { normalizeApiError } from '@/utils/errors';

export type DineInKitchenDispatchKind = 'send' | 'reprint';

export type DineInKitchenDispatchResult =
  | { ok: true; feedback: 'queued' | 'note_only' | 'reprint_queued' | 'no_new_items'; message: string }
  | { ok: false; reason: 'offline' | 'no_table' | 'dispatch_failed'; message: string };

/**
 * CERT-GAP-020: Server kitchen dispatch for dine-in tables (web parity).
 * Local printer fallback remains the caller's responsibility when offline / no table.
 */
export async function runDineInServerKitchenDispatch(params: {
  tableId: string | null | undefined;
  online: boolean;
  kind?: DineInKitchenDispatchKind;
  clientOpId?: string;
}): Promise<DineInKitchenDispatchResult> {
  if (!params.online) {
    return { ok: false, reason: 'offline', message: 'إرسال المطبخ للطاولة يحتاج اتصالاً بالخادم.' };
  }
  if (!params.tableId) {
    return { ok: false, reason: 'no_table', message: 'لا توجد طاولة محددة لإرسال المطبخ.' };
  }

  const clientOpId = params.clientOpId ?? createUuid();
  const kind = params.kind ?? 'send';

  try {
    const response =
      kind === 'reprint'
        ? await diningAPI.reprintKitchen(params.tableId, { client_op_id: clientOpId })
        : await diningAPI.dispatchKitchen(params.tableId, { client_op_id: clientOpId });
    const data = (response.data ?? response) as Record<string, unknown>;
    const code = typeof data.code === 'string' ? data.code : '';
    const jobsCreated = Number(data.jobs_created ?? 0);

    if (code === 'kitchen_note_only_no_delta') {
      return { ok: true, feedback: 'note_only', message: 'لا توجد أصناف جديدة للمطبخ (ملاحظة فقط).' };
    }
    if (kind === 'reprint') {
      return { ok: true, feedback: 'reprint_queued', message: 'تمت إعادة طباعة تذكرة المطبخ للطاولة.' };
    }
    if (!Number.isFinite(jobsCreated) || jobsCreated <= 0) {
      return { ok: true, feedback: 'no_new_items', message: 'لا توجد أصناف جديدة لإرسالها للمطبخ.' };
    }
    return { ok: true, feedback: 'queued', message: 'تم إرسال تذكرة المطبخ للطاولة.' };
  } catch (err) {
    return { ok: false, reason: 'dispatch_failed', message: normalizeApiError(err).message };
  }
}
