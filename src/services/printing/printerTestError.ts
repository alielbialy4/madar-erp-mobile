export type PrinterTestErrorKind =
  | 'permission'
  | 'invalid_address'
  | 'timeout'
  | 'unreachable'
  | 'transport_unavailable'
  | 'unknown';

function errorFields(error: unknown): { codes: string[]; messages: string[] } {
  const codes: string[] = [];
  const messages: string[] = [];
  if (typeof error === 'string') {
    const text = error.toLowerCase();
    const tokens = [
      'NETWORK_TCP_UNAVAILABLE', 'BT_MODULE_MISSING', 'BT_RAW_UNSUPPORTED', 'TRANSPORT_UNAVAILABLE',
      'NATIVE_MODULE_UNAVAILABLE', 'PRINT_PERMISSION_DENIED', 'BLUETOOTH_PERMISSION_DENIED',
      'PERMISSION_DENIED', 'EACCES', 'EPERM', 'INVALID_IP', 'INVALID_ADDRESS', 'BT_ADDRESS_REQUIRED',
      'EINVAL', 'EAFNOSUPPORT', 'ENOTFOUND', 'EAI_NONAME', 'TCP_TIMEOUT', 'ETIMEDOUT',
      'ECONNABORTED', 'TCP_CONNECT_FAILED', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN',
    ];
    for (const token of tokens) if (text.includes(token.toLowerCase())) codes.push(token);
    messages.push(text);
    return { codes, messages };
  }
  let current: unknown = error;
  for (let depth = 0; depth < 3 && current && typeof current === 'object'; depth += 1) {
    const value = current as Record<string, unknown>;
    for (const key of ['code', 'causeCode', 'nativeErrorCode']) {
      if (typeof value[key] === 'string') codes.push((value[key] as string).toUpperCase());
    }
    if (typeof value.message === 'string') messages.push(value.message.toLowerCase());
    current = value.cause;
  }
  return { codes, messages };
}

export function classifyPrinterTestError(error: unknown, transportSupported = true): PrinterTestErrorKind {
  if (!transportSupported) return 'transport_unavailable';
  const { codes, messages } = errorFields(error);
  const codeSet = new Set(codes);
  const text = messages.join(' ');

  if (['NETWORK_TCP_UNAVAILABLE', 'BT_MODULE_MISSING', 'BT_RAW_UNSUPPORTED', 'TRANSPORT_UNAVAILABLE', 'NATIVE_MODULE_UNAVAILABLE'].some((code) => codeSet.has(code))) {
    return 'transport_unavailable';
  }
  if (['PRINT_PERMISSION_DENIED', 'BLUETOOTH_PERMISSION_DENIED', 'PERMISSION_DENIED', 'EACCES', 'EPERM'].some((code) => codeSet.has(code))) {
    return 'permission';
  }
  if (['INVALID_IP', 'INVALID_ADDRESS', 'BT_ADDRESS_REQUIRED', 'EINVAL', 'EAFNOSUPPORT', 'ENOTFOUND', 'EAI_NONAME'].some((code) => codeSet.has(code))) {
    return 'invalid_address';
  }
  if (['TCP_TIMEOUT', 'ETIMEDOUT', 'ECONNABORTED'].some((code) => codeSet.has(code))) return 'timeout';
  if (text.includes('timed out') || text.includes('timeout') || text.includes('انتهت المهلة')) return 'timeout';
  if (['TCP_CONNECT_FAILED', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN'].some((code) => codeSet.has(code))) {
    return 'unreachable';
  }
  if (text.includes('connection refused') || text.includes('host unreachable') || text.includes('network is unreachable')) return 'unreachable';

  if ((text.includes('permission') && ['denied', 'missing', 'required', 'requires', 'needs', 'not granted'].some((word) => text.includes(word))) ||
    (text.includes('إذن') && ['رفض', 'مرفوض', 'مطلوب', 'لم يتم منحه'].some((word) => text.includes(word)))) {
    return 'permission';
  }
  return 'unknown';
}
