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
    const validationMessage = firstError(validation);
    if (status === 400) {
      return { status, message: data?.message || 'طلب غير صالح.', validation, code: data?.code, data: data?.data };
    }
    if (status === 403) {
      return { status, message: data?.message || 'ليس لديك صلاحية لتنفيذ هذه العملية.', validation, code: data?.code };
    }
    if (status === 404) {
      return { status, message: data?.message || 'العنصر المطلوب غير موجود.', validation, code: data?.code };
    }
    if (status === 409) {
      return {
        status,
        message: data?.message || 'تعارض في البيانات. يرجى التحديث والمحاولة مرة أخرى.',
        validation,
        code: data?.code,
        data: data?.data,
      };
    }
    if (status === 422) {
      return {
        status,
        message: validationMessage || data?.message || 'بيانات النموذج غير صحيحة',
        validation,
        code: data?.code,
      };
    }
    if (status === 429) {
      return {
        status,
        message: data?.message || 'تم إرسال طلبات كثيرة جدًا. يرجى الانتظار قليلًا ثم المحاولة.',
        validation,
        code: data?.code,
      };
    }
    if (status === 401) {
      return { status, message: data?.message || 'انتهت الجلسة. سجّل الدخول مرة أخرى.', code: data?.code };
    }
    if (status && status >= 500) {
      return {
        status,
        message: data?.message || 'حدث خطأ في الخادم. يرجى المحاولة لاحقًا.',
        validation,
        code: data?.code,
      };
    }
    if (!axiosError.response) {
      return { message: networkMessage(axiosError), code: axiosError.code };
    }
    return { status, message: data?.message || axiosError.message || fallback, validation, code: data?.code, data: data?.data };
  }
  if (error instanceof Error) return { message: error.message };
  return { message: fallback };
}
