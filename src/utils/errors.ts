import { AxiosError } from 'axios';
import { firstError } from './data';

export type ApiErrorCategory =
  | 'auth'
  | 'permission'
  | 'validation'
  | 'conflict'
  | 'not_found'
  | 'rate_limit'
  | 'server'
  | 'network'
  | 'canceled'
  | 'client'
  | 'unknown';

export type NormalizedApiError = {
  status?: number;
  message: string;
  validation?: Record<string, string[] | string>;
  code?: string;
  retryable?: boolean;
  category?: ApiErrorCategory;
};

function networkMessage(error: AxiosError): string {
  const code = error.code ?? '';
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
    return 'استغرق الاتصال وقتًا أطول من المعتاد. تحقق من الشبكة ثم أعد المحاولة.';
  }
  return 'تعذر الوصول إلى خادم مدار حاليًا. تحقق من اتصال الإنترنت أو تواصل مع مسؤول النظام.';
}

function isCanceledAxiosError(error: AxiosError): boolean {
  const code = String(error.code ?? '').toUpperCase();
  const name = String(error.name ?? '');
  return code === 'ERR_CANCELED' || name === 'CanceledError' || name === 'AbortError';
}

function safePayloadObject(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  return data as Record<string, unknown>;
}

function extractSafeStringMessage(data: unknown): string | null {
  if (typeof data !== 'string') return null;
  const trimmed = data.trim();
  if (!trimmed) return null;
  // Never leak raw HTML error pages or proxy dumps to operators.
  if (/^\s*</.test(trimmed) || /<html|<body|<!doctype/i.test(trimmed)) {
    return null;
  }
  return trimmed.length > 240 ? trimmed.slice(0, 240) : trimmed;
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
  const axiosError = error as AxiosError<{ data?: Record<string, unknown>; table_draft_generation?: number }>;
  const sale = axiosError.response?.data?.data;
  if (!sale || typeof sale !== 'object') return null;
  const gen = axiosError.response?.data?.table_draft_generation;
  return gen != null && sale.table_draft_generation == null
    ? { ...sale, table_draft_generation: gen }
    : sale;
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  const fallback = 'تعذر الاتصال بالخادم';
  if (error && typeof error === 'object' && ('isAxiosError' in error || 'response' in error || 'code' in error)) {
    const axiosError = error as AxiosError<any>;
    if (isCanceledAxiosError(axiosError)) {
      return {
        message: 'تم إلغاء الطلب قبل اكتماله.',
        code: 'request_canceled',
        retryable: true,
        category: 'canceled',
      };
    }
    const status = axiosError.response?.status;
    const rawData = axiosError.response?.data;
    const data = safePayloadObject(rawData);
    const validation = (data?.errors as Record<string, string[] | string> | undefined);
    const validationMessage = firstError(validation);
    const serverText =
      (typeof data?.message === 'string' && data.message.trim() ? data.message.trim() : null) ??
      extractSafeStringMessage(rawData);
    const code = typeof data?.code === 'string' ? data.code : undefined;

    if (!axiosError.response || status === 0) {
      return {
        message: networkMessage(axiosError),
        retryable: true,
        category: 'network',
      };
    }
    if (status === 401) {
      return {
        status,
        message: serverText || 'انتهت الجلسة. سجّل الدخول مرة أخرى.',
        code,
        retryable: false,
        category: 'auth',
      };
    }
    if (status === 403) {
      return {
        status,
        message: serverText || 'ليس لديك صلاحية لتنفيذ هذه العملية.',
        validation,
        code,
        retryable: false,
        category: 'permission',
      };
    }
    if (status === 404) {
      if (serverText && serverText.includes('Tenant account was not found')) {
        return {
          status,
          message: 'حساب المستأجر غير موجود.',
          validation,
          code,
          retryable: false,
          category: 'not_found',
        };
      }
      return {
        status,
        message: serverText || 'العنصر المطلوب غير موجود أو تم حذفه.',
        validation,
        code,
        retryable: false,
        category: 'not_found',
      };
    }
    if (status === 408) {
      return {
        status,
        message: serverText || 'انتهت مهلة الطلب لدى الخادم. أعد المحاولة بعد قليل.',
        code,
        retryable: true,
        category: 'network',
      };
    }
    if (status === 409) {
      return {
        status,
        message: serverText || 'يوجد تعارض مع حالة السجل الحالية. حدّث البيانات ثم أعد المحاولة.',
        validation,
        code,
        retryable: false,
        category: 'conflict',
      };
    }
    if (status === 422) {
      const rawMsg = validationMessage || serverText || 'بيانات النموذج غير صحيحة';
      const friendlyMap: Record<string, string> = {
        register_session_required: 'يجب فتح جلسة نقطة بيع (درج) نشطة أولاً.',
        register_drawer_mismatch: 'حساب التحصيل المحدد لا يطابق درج نقطة البيع المفتوحة.',
        register_session_cashier_mismatch: 'هذه الجلسة مفتوحة لكاشير آخر.',
      };
      return {
        status,
        message: friendlyMap[rawMsg] ?? rawMsg,
        validation,
        code,
        retryable: false,
        category: 'validation',
      };
    }
    if (status === 429) {
      return {
        status,
        message: serverText || 'تم إرسال طلبات كثيرة خلال وقت قصير. انتظر قليلاً ثم أعد المحاولة.',
        code,
        retryable: true,
        category: 'rate_limit',
      };
    }
    if (status === 400) {
      return {
        status,
        message: validationMessage || serverText || 'الطلب غير صالح. راجع البيانات المدخلة.',
        validation,
        code,
        retryable: false,
        category: 'client',
      };
    }
    if (status != null && status >= 500) {
      return {
        status,
        message:
          serverText ||
          'حدث عطل مؤقت في الخادم. لم يتم فقدان البيانات المحلية؛ أعد المحاولة بعد قليل.',
        code,
        retryable: true,
        category: 'server',
      };
    }
    return {
      status,
      message: serverText || fallback,
      validation,
      code,
      retryable: status != null ? status >= 500 : true,
      category: 'unknown',
    };
  }
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'CanceledError') {
      return { message: 'تم إلغاء العملية قبل اكتمالها.', code: 'request_canceled', retryable: true, category: 'canceled' };
    }
    return { message: error.message || fallback, category: 'unknown' };
  }
  return { message: fallback, category: 'unknown' };
}
