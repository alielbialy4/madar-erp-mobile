export type PrintOutcomeKind = 'failed' | 'unknown';

export class PrintTransportError extends Error {
  code: string;
  outcome: PrintOutcomeKind;
  retryable: boolean;

  constructor(
    code: string,
    message: string,
    options?: { outcome?: PrintOutcomeKind; retryable?: boolean },
  ) {
    super(message);
    this.code = code;
    this.outcome = options?.outcome ?? 'failed';
    this.retryable = options?.retryable ?? true;
    this.name = 'PrintTransportError';
  }
}

export function isUnknownTransferError(err: unknown): boolean {
  if (err instanceof PrintTransportError) {
    return err.outcome === 'unknown' || err.code === 'PRINT_TRANSFER_UNKNOWN' || err.code === 'TCP_WRITE_FAILED';
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return msg.includes('PRINT_TRANSFER_UNKNOWN') || msg.includes('TCP_WRITE_FAILED');
}

export function isConnectFailureError(err: unknown): boolean {
  if (isUnknownTransferError(err)) return false;
  if (err instanceof PrintTransportError) {
    return (
      err.code === 'PRINT_CONNECT_FAILED' ||
      err.code === 'TCP_CONNECT_FAILED' ||
      err.code === 'TCP_TIMEOUT'
    );
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /PRINT_CONNECT_FAILED|EHOSTUNREACH|ECONNREFUSED|ENETUNREACH|ETIMEDOUT|SocketTimeoutException|ConnectException|No route to host|failed to connect/i.test(
    msg,
  );
}

export function formatArabicPrintError(
  err: unknown,
  target?: { ip?: string | null; port?: number | null },
): PrintTransportError {
  if (err instanceof PrintTransportError) return err;
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const endpoint = target?.ip?.trim()
    ? `${target.ip.trim()}:${target.port ?? 9100}`
    : null;
  const at = endpoint ? ` (${endpoint})` : '';

  if (isUnknownTransferError(err)) {
    return new PrintTransportError(
      'PRINT_TRANSFER_UNKNOWN',
      `انقطع الاتصال أثناء إرسال الطباعة${at} — تحقق من الورق قبل إعادة المحاولة لتجنب التكرار.`,
      { outcome: 'unknown', retryable: true },
    );
  }
  if (/EHOSTUNREACH|ENETUNREACH|No route to host/i.test(raw)) {
    return new PrintTransportError(
      'PRINT_CONNECT_FAILED',
      `تعذر الوصول إلى الطابعة${at} — تحقق من تشغيل الطابعة واتصال الشبكة.`,
      { outcome: 'failed', retryable: true },
    );
  }
  if (/ECONNREFUSED|Connection refused/i.test(raw)) {
    return new PrintTransportError(
      'PRINT_CONNECT_FAILED',
      `الطابعة رفضت الاتصال${at} — تحقق من المنفذ أو أن الطابعة غير مشغولة.`,
      { outcome: 'failed', retryable: true },
    );
  }
  if (/ETIMEDOUT|SocketTimeoutException|timed out|after \d+ms/i.test(raw)) {
    return new PrintTransportError(
      'TCP_TIMEOUT',
      `انتهت مهلة الاتصال بالطابعة${at} — تأكد أن الطابعة متصلة بالشبكة.`,
      { outcome: 'failed', retryable: true },
    );
  }
  if (isConnectFailureError(err)) {
    return new PrintTransportError(
      'PRINT_CONNECT_FAILED',
      `تعذر الاتصال بالطابعة${at} — تحقق من عنوان IP وتشغيل الطابعة.`,
      { outcome: 'failed', retryable: true },
    );
  }
  return new PrintTransportError(
    'PRINT_FAILED',
    raw && /[\u0600-\u06FF]/.test(raw) ? raw : `فشل إرسال أمر الطباعة${at} — يمكنك إعادة المحاولة.`,
    { outcome: 'failed', retryable: true },
  );
}
