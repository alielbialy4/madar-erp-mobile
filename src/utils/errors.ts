import { AxiosError } from 'axios';
import { firstError } from './data';

export type NormalizedApiError = {
  status?: number;
  message: string;
  validation?: Record<string, string[] | string>;
  code?: string;
  data?: unknown;
  isCanceled?: boolean;
  committed?: boolean;
  transactionId?: string | number | null;
};

function networkMessage(error: AxiosError): string {
  const code = error.code ?? '';
  if (code === 'ECONNABORTED') {
    return 'استغرق الاتصال وقتًا أطول من المعتاد. تحقق من الشبكة ثم أعد المحاولة.';
  }
  return 'تعذر الوصول إلى خادم مدار حاليًا. تحقق من اتصال الإنترنت أو تواصل مع مسؤول النظام.';
}

export function isTableOrderConflictError(error: unknown): boolean {
  if (error && typeof error === 'object' && 'isAxiosError' in error) {
    const axiosError = error as AxiosError<{ code?: string }>;
    return axiosError.response?.status === 409 && axiosError.response?.data?.code === 'table_order_conflict';
  }
  return false;
}

export function getTableOrderConflictSale(error: unknown): Record<string, unknown> | null {
  if (!isTableOrderConflictError(error)) return null;
  const axiosError = error as AxiosError<{ data?: Record<string, unknown> }>;
  const sale = axiosError.response?.data?.data;
  return sale && typeof sale === 'object' ? sale : null;
}

export function getTableOrderConflictGeneration(error: unknown): number | null {
  if (!isTableOrderConflictError(error)) return null;
  const axiosError = error as AxiosError<{ table_draft_generation?: unknown }>;
  const raw = axiosError.response?.data?.table_draft_generation;
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.trunc(raw) : null;
}

const BACKEND_CODE_LABELS_AR: Record<string, string> = {
  register_session_required:
    'يجب فتح جلسة صندوق كاشير نشطة لتنفيذ العملية المالية.',
  register_session_cashier_mismatch:
    'جلسة صندوق الكاشير المحددة مفتوحة باسم موظف آخر. اختر صندوقاً متاحاً أو اطلب من المدير إغلاق الجلسة الحالية.',
  register_context_invalid: 'بيانات جلسة صندوق الكاشير غير صالحة. أعد اختيار الصندوق.',
  register_session_mismatch: 'جلسة الكاشير لا تطابق جهاز الصندوق المحدد.',
  register_session_closed: 'جلسة صندوق الكاشير مغلقة. افتح جلسة جديدة للمتابعة.',
  register_shift_closed: 'وردية الفرع المرتبطة بالجلسة مغلقة.',
  pos_register_inactive: 'جهاز الكاشير المحدد غير نشط حالياً.',
  register_drawer_mismatch: 'حساب درج النقدية لا يطابق جلسة الكاشير الحالية.',
  register_shift_mismatch: 'جلسة الكاشير تنتمي إلى وردية سابقة.',
  register_context_unauthorized: 'غير مصرح لحسابك باستخدام جلسة صندوق الكاشير المحددة.',
  delivery_protocol_downgrade:
    'نقطة البيع تستخدم عقد التوصيل المحدث (V2). حدّث الشاشة وأعد المحاولة.',
};

function humanizeBackendErrorMessage(raw: unknown, fallback: string): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return fallback;
  return BACKEND_CODE_LABELS_AR[str] ?? str;
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  const fallback = 'تعذر الاتصال بالخادم';
  if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'STALE_CONTEXT') {
    return {
      message: error instanceof Error ? error.message : 'تم تجاهل الاستجابة لتغير الفرع أو الجلسة.',
      code: 'STALE_CONTEXT',
      isCanceled: true,
    };
  }
  if (error && typeof error === 'object' && (error as { code?: string }).code === 'COMMITTED_CONTEXT_CHANGED') {
    const committed = error as { message?: string; acknowledgement?: unknown; transactionId?: string | number | null };
    return {
      code: 'COMMITTED_CONTEXT_CHANGED',
      message: committed.message || 'تم حفظ العملية في سياق سابق. لا تُعد تنفيذها قبل مراجعة سجل العملية.',
      data: committed.acknowledgement,
      committed: true,
      transactionId: committed.transactionId ?? null,
    };
  }
  if (error && typeof error === 'object' && (error as { code?: string }).code === 'MUTATION_OUTCOME_UNKNOWN') {
    const uncertain = error as { message?: string; acknowledgement?: unknown; transactionId?: string | number | null };
    return {
      code: 'MUTATION_OUTCOME_UNKNOWN',
      message: uncertain.message || 'تعذر تأكيد نتيجة العملية بعد تغيّر السياق. راجع السجل قبل إعادة المحاولة.',
      data: uncertain.acknowledgement,
      committed: false,
      transactionId: uncertain.transactionId ?? null,
    };
  }
  if (error && typeof error === 'object' && 'isAxiosError' in error) {
    const axiosError = error as AxiosError<any>;
    if (axiosError.code === 'ERR_CANCELED') {
      return { message: 'تم إلغاء الطلب.', code: 'ERR_CANCELED', isCanceled: true };
    }
    const status = axiosError.response?.status;
    const data = axiosError.response?.data;
    const validation = data?.errors;
    const rawValidationMessage = firstError(validation);
    const validationMessage = rawValidationMessage
      ? humanizeBackendErrorMessage(rawValidationMessage, rawValidationMessage)
      : undefined;
    const rawDataMessage = typeof data?.message === 'string' ? data.message : undefined;
    const dataMessage = rawDataMessage
      ? humanizeBackendErrorMessage(rawDataMessage, rawDataMessage)
      : undefined;
    if (status === 400) {
      return { status, message: dataMessage || 'طلب غير صالح.', validation, code: data?.code, data: data?.data };
    }
    if (status === 403) {
      return { status, message: dataMessage || 'ليس لديك صلاحية لتنفيذ هذه العملية.', validation, code: data?.code };
    }
    if (status === 404) {
      return { status, message: dataMessage || 'العنصر المطلوب غير موجود.', validation, code: data?.code };
    }
    if (status === 409) {
      return {
        status,
        message: dataMessage || 'تعارض في البيانات. يرجى التحديث والمحاولة مرة أخرى.',
        validation,
        code: data?.code,
        data: data?.data,
      };
    }
    if (status === 422) {
      return {
        status,
        message: validationMessage || dataMessage || 'بيانات النموذج غير صحيحة',
        validation,
        code: data?.code,
      };
    }
    if (status === 429) {
      return {
        status,
        message: dataMessage || 'تم إرسال طلبات كثيرة جدًا. يرجى الانتظار قليلًا ثم المحاولة.',
        validation,
        code: data?.code,
      };
    }
    if (status === 401) {
      return { status, message: dataMessage || 'انتهت الجلسة. سجّل الدخول مرة أخرى.', code: data?.code };
    }
    if (status && status >= 500) {
      return {
        status,
        message: dataMessage || 'حدث خطأ في الخادم. يرجى المحاولة لاحقًا.',
        validation,
        code: data?.code,
      };
    }
    if (!axiosError.response) {
      return { message: networkMessage(axiosError), code: axiosError.code };
    }
    return { status, message: dataMessage || axiosError.message || fallback, validation, code: data?.code, data: data?.data };
  }
  if (error instanceof Error) return { message: error.message };
  return { message: fallback };
}
