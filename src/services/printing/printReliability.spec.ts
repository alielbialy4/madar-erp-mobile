/**
 * Run: npx tsx src/services/printing/printReliability.spec.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatArabicPrintError,
  isConnectFailureError,
  isUnknownTransferError,
  PrintTransportError,
} from './printTransportError';

function testErrorClassification() {
  const unreachable = new Error(
    'failed to connect to /192.168.0.250 (port 9100) after 8000ms: isConnected failed: EHOSTUNREACH (No route to host)',
  );
  assert.equal(isConnectFailureError(unreachable), true);
  assert.equal(isUnknownTransferError(unreachable), false);

  const formattedUnreachable = formatArabicPrintError(unreachable, {
    ip: '192.168.0.250',
    port: 9100,
  });
  assert.equal(formattedUnreachable.code, 'PRINT_CONNECT_FAILED');
  assert.equal(formattedUnreachable.outcome, 'failed');
  assert.match(formattedUnreachable.message, /192\.168\.0\.250:9100/);
  assert.match(formattedUnreachable.message, /تعذر الوصول إلى الطابعة/);

  const unknownWrite = new Error('PRINT_TRANSFER_UNKNOWN: broken pipe during socket write');
  assert.equal(isUnknownTransferError(unknownWrite), true);
  assert.equal(isConnectFailureError(unknownWrite), false);

  const formattedUnknown = formatArabicPrintError(unknownWrite, {
    ip: '192.168.0.150',
    port: 9100,
  });
  assert.equal(formattedUnknown.code, 'PRINT_TRANSFER_UNKNOWN');
  assert.equal(formattedUnknown.outcome, 'unknown');
  assert.match(formattedUnknown.message, /تحقق من الورق/);

  const existing = new PrintTransportError('TCP_WRITE_FAILED', 'انقطع الاتصال', {
    outcome: 'unknown',
    retryable: true,
  });
  assert.equal(formatArabicPrintError(existing), existing);
  assert.equal(isUnknownTransferError(existing), true);
}

function testDefPrint005Contracts() {
  const root = path.resolve(__dirname, '../..');
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

  const printEngine = read('services/printing/printEngine.ts');
  assert.doesNotMatch(
    printEngine,
    /if\s*\(\s*buffer\.length\s*===\s*0\s*\)\s*return\s*;/,
    'dispatchBuffer must throw instead of silently returning on empty buffer',
  );
  assert.match(
    printEngine,
    /enqueuePrintJob\(\{\s*type:\s*'receipt'/,
    'failed checkout receipt print must enqueue retryable job in printQueue',
  );
  assert.match(
    printEngine,
    /enqueuePrintJob\(\{\s*type:\s*'kitchen'/,
    'failed checkout kitchen print must enqueue retryable job in printQueue',
  );

  const receiptRaster = read('services/printing/receiptRaster.ts');
  assert.doesNotMatch(
    receiptRaster,
    /if\s*\(\s*alreadySent\s*\|\|\s*buffer\.length\s*===\s*0\s*\)\s*return\s*;/,
    'dispatchReceiptBuffer must throw on empty buffer when not alreadySent',
  );

  const nativeCapture = read('services/printing/nativeCapturePrint.ts');
  assert.match(
    nativeCapture,
    /throw formatArabicPrintError/,
    'native capture/print failure must throw Arabic PrintTransportError instead of returning false',
  );
  assert.match(
    nativeCapture,
    /!isUnknownTransferError\(err\)/,
    'must not blindly auto-retry when transfer outcome is unknown',
  );

  const kitchenPrint = read('services/pos/posKitchenPrint.ts');
  assert.match(
    kitchenPrint,
    /job\.status\s*===\s*'printed'/,
    'printKitchenFromCart must check job.status instead of assuming success',
  );

  const printerForm = read('screens/settings/PrinterProfileFormScreen.tsx');
  assert.match(
    printerForm,
    /setSavedId\(/,
    'PrinterProfileFormScreen must store saved profile id after upsert (DEF-PRINT-001)',
  );
}

testErrorClassification();
testDefPrint005Contracts();
console.log('printReliability.spec.ts: OK');
