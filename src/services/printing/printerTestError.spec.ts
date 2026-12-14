import assert from 'node:assert/strict';
import { classifyPrinterTestError } from './printerTestError';

assert.equal(classifyPrinterTestError({ code: 'NETWORK_TCP_UNAVAILABLE' }), 'transport_unavailable');
assert.equal(classifyPrinterTestError({ code: 'BT_MODULE_MISSING' }), 'transport_unavailable');
assert.equal(classifyPrinterTestError({ code: 'BT_RAW_UNSUPPORTED' }), 'transport_unavailable');
assert.equal(classifyPrinterTestError({ code: 'TCP_CONNECT_FAILED', causeCode: 'ECONNREFUSED' }), 'unreachable');
assert.equal(classifyPrinterTestError({ code: 'TCP_CONNECT_FAILED', causeCode: 'ETIMEDOUT' }), 'timeout');
assert.equal(classifyPrinterTestError({ code: 'TCP_CONNECT_FAILED', causeCode: 'EAI_NONAME' }), 'invalid_address');
assert.equal(classifyPrinterTestError({ code: 'PERMISSION_DENIED' }), 'permission');
assert.equal(classifyPrinterTestError(new Error('Permission denied by Android')), 'permission');
assert.equal(classifyPrinterTestError(new Error('Requires android.permission.BLUETOOTH_CONNECT')), 'permission');
assert.equal(classifyPrinterTestError('فشل الاتصال بالطابعة — انتهت المهلة'), 'timeout');
assert.equal(classifyPrinterTestError('TCP_CONNECT_FAILED: connect ECONNREFUSED'), 'unreachable');
assert.equal(classifyPrinterTestError(new Error('Unclassified output failure')), 'unknown');
assert.equal(classifyPrinterTestError(new Error('Any failure'), false), 'transport_unavailable');

console.log('printerTestError.spec.ts: OK');
