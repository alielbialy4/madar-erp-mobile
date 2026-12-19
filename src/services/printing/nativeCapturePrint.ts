import type { PrintCaptureJob, PrinterProfile } from '@/types/printing';
import { capturePrint, type PrintCaptureResult } from './printCaptureRegistry';
import {
  isNativeThermalPrintAvailable,
  printReceiptNativeFromCapture,
  shouldUseNativeThermalPrint,
  warmupNativePrinter,
} from './androidNativeThermalPrinter';
import { recordPrintTimingSync, recordReceiptPrintPathSync } from './printDiagnostics';
import {
  formatArabicPrintError,
  isConnectFailureError,
  isUnknownTransferError,
  PrintTransportError,
} from './printTransportError';

export async function warmupForNativePrint(profile: PrinterProfile): Promise<void> {
  if (
    profile.connection_type === 'network_tcp' &&
    profile.ip?.trim() &&
    shouldUseNativeThermalPrint(profile) &&
    (await isNativeThermalPrintAvailable())
  ) {
    await warmupNativePrinter(profile.ip!, profile.port);
  }
}

export async function captureJobWithWarmup(job: PrintCaptureJob): Promise<PrintCaptureResult> {
  await warmupForNativePrint(job.profile);
  return capturePrint(job);
}

export async function tryNativePrintAfterCapture(
  captured: PrintCaptureResult,
  profile: PrinterProfile,
): Promise<boolean> {
  if (!shouldUseNativeThermalPrint(profile)) {
    throw new PrintTransportError(
      'NATIVE_PRINTER_UNSUPPORTED',
      'مسار طباعة الصورة المباشر (TCP) متاح على أجهزة Android مع عنوان IP صحيح.',
      { outcome: 'failed', retryable: false },
    );
  }
  if (!(await isNativeThermalPrintAvailable())) {
    throw new PrintTransportError(
      'NATIVE_PRINTER_UNAVAILABLE',
      'وحدة الطباعة الحرارية الأصلية غير متاحة في هذه النسخة — أعد بناء التطبيق.',
      { outcome: 'failed', retryable: false },
    );
  }
  if (!captured.pngUri?.trim() && !captured.pngBase64) {
    throw new PrintTransportError(
      'CAPTURE_EMPTY',
      'فشل تجهيز صورة الإيصال للطباعة — لم يتم التقاط بيانات صالحة.',
      { outcome: 'failed', retryable: true },
    );
  }

  let lastRawError: string | null = null;
  let lastCaught: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await printReceiptNativeFromCapture(captured, profile);
      recordReceiptPrintPathSync(profile.id, profile.name, 'raster', null);
      recordPrintTimingSync({ native_fallback_reason: null, print_path: 'native_android' });
      return true;
    } catch (err) {
      lastCaught = err;
      lastRawError = err instanceof Error ? err.message : 'فشل الطباعة الأصلية';
      // Retry at most once ONLY when connection failed before any bytes were sent.
      // Never auto-retry when transfer outcome is unknown (avoids duplicate kitchen tickets).
      if (attempt === 0 && isConnectFailureError(err) && !isUnknownTransferError(err)) {
        continue;
      }
      break;
    }
  }

  recordPrintTimingSync({
    native_fallback_reason: lastRawError ?? 'فشل الطباعة الأصلية',
  });
  throw formatArabicPrintError(lastCaught, { ip: profile.ip, port: profile.port });
}

export async function captureAndPrintNative(job: PrintCaptureJob): Promise<{ alreadySent: boolean }> {
  try {
    const captured = await captureJobWithWarmup(job);
    const ok = await tryNativePrintAfterCapture(captured, job.profile);
    return { alreadySent: ok };
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'فشل التقاط الصورة';
    recordPrintTimingSync({ native_fallback_reason: raw });
    throw formatArabicPrintError(err, { ip: job.profile.ip, port: job.profile.port });
  }
}
