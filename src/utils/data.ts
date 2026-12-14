import type { ApiEnvelope, PaginationMeta } from '@/types/api';

export function extractData<T>(response: ApiEnvelope<T> | T | undefined | null): T | undefined {
  if (!response) return undefined;
  if (typeof response === 'object' && 'status' in response && (response as ApiEnvelope<T>).status === 'error') {
    const envelope = response as ApiEnvelope<T>;
    throw new Error(envelope.message || 'تعذر تنفيذ العملية');
  }
  if (typeof response === 'object' && 'data' in response) return (response as ApiEnvelope<T>).data;
  if (
    typeof response === 'object' &&
    'result' in response &&
    response.result &&
    typeof response.result === 'object' &&
    'data' in (response.result as Record<string, unknown>)
  ) {
    return (response.result as { data: T }).data;
  }
  return response as T;
}

/** Throws when API returns HTTP 200 with `status: 'error'`. */
export function assertEnvelopeSuccess<T>(envelope: ApiEnvelope<T>): T {
  if (envelope.status === 'error') {
    throw new Error(envelope.message || 'تعذر تنفيذ العملية');
  }
  return envelope.data as T;
}

/** Merge list rows; later rows win. Uses `id` when present, otherwise index in batch. */
export function mergeListRowsById<T>(current: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  const order: string[] = [];

  const add = (row: T, fallbackKey: string) => {
    const record = row as Record<string, unknown>;
    const key = record?.id != null && record.id !== '' ? `id:${String(record.id)}` : fallbackKey;
    if (!map.has(key)) order.push(key);
    map.set(key, row);
  };

  current.forEach((row, i) => add(row, `cur-${i}`));
  incoming.forEach((row, i) => add(row, `new-${i}`));

  return order.map((key) => map.get(key)!);
}

export function extractArray<T>(response: unknown): T[] {
  if (!response) return [];
  const envelope = response as ApiEnvelope<unknown>;
  const data = envelope.data;
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    for (const key of ['data', 'items', 'rows', 'sales', 'products', 'customers', 'suppliers', 'purchases', 'transactions', 'tables', 'orders', 'notifications', 'refunds', 'expenses', 'coupons', 'balances']) {
      if (Array.isArray(obj[key])) return obj[key] as T[];
    }
  }
  if (Array.isArray(response)) return response as T[];
  return [];
}

export function extractPagination(response: unknown): PaginationMeta | undefined {
  if (!response || typeof response !== 'object') return undefined;
  const obj = response as Record<string, unknown>;
  if (obj.pagination && typeof obj.pagination === 'object') return obj.pagination as PaginationMeta;
  if (obj.meta && typeof obj.meta === 'object' && 'current_page' in (obj.meta as Record<string, unknown>)) {
    return obj.meta as PaginationMeta;
  }
  const data = obj.data;
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    if ('pagination' in d && d.pagination && typeof d.pagination === 'object') {
      return d.pagination as PaginationMeta;
    }
    if ('meta' in d && d.meta && typeof d.meta === 'object' && 'current_page' in (d.meta as Record<string, unknown>)) {
      return d.meta as PaginationMeta;
    }
    if ('current_page' in d && 'last_page' in d) {
      return {
        current_page: Number(d.current_page ?? 1),
        last_page: Number(d.last_page ?? 1),
        per_page: Number(d.per_page ?? 20),
        total: Number(d.total ?? 0),
      } as PaginationMeta;
    }
  }
  return undefined;
}

export function firstError(errors?: Record<string, string[] | string>): string | undefined {
  if (!errors) return undefined;
  const first = Object.values(errors)[0];
  return Array.isArray(first) ? first[0] : first;
}
