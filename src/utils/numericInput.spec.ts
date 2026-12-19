import assert from 'node:assert/strict';
import {
  isIntermediateNumericText,
  normalizeNumericDigits,
  parseLocalizedNumber,
  sanitizeNumericText,
} from './numericInput';

// 1. Arabic-Indic and Extended Arabic-Indic digit normalization
assert.equal(normalizeNumericDigits('١٢٣٤٥٦٧٨٩٠'), '1234567890');
assert.equal(normalizeNumericDigits('۱۲۳۴۵۶۷۸۹۰'), '1234567890');
assert.equal(normalizeNumericDigits('١٢٫٥٠'), '12.50');
assert.equal(normalizeNumericDigits('0,5'), '0.5');

// 2. Preserves valid intermediate typing states without forcing 0 or dropping decimal
assert.equal(sanitizeNumericText(''), '');
assert.equal(sanitizeNumericText('0.'), '0.');
assert.equal(sanitizeNumericText('.5'), '.5');
assert.equal(sanitizeNumericText('١٠٫'), '10.');
assert.equal(sanitizeNumericText('٠٫٥'), '0.5');
assert.equal(isIntermediateNumericText('0.'), true);
assert.equal(isIntermediateNumericText('.'), true);
assert.equal(isIntermediateNumericText(''), true);
assert.equal(isIntermediateNumericText('0.5'), false);

// 3. Prevents duplicate decimal points and non-numeric garbage
assert.equal(sanitizeNumericText('1.2.3'), '1.23');
assert.equal(sanitizeNumericText('abc12.50xyz'), '12.50');
assert.equal(sanitizeNumericText('12.3456', { maxDecimals: 2 }), '12.34');
assert.equal(sanitizeNumericText('١٥.٥', { allowDecimal: false }), '155');

// 4. Localized numeric parsing
assert.equal(parseLocalizedNumber('١٠'), 10);
assert.equal(parseLocalizedNumber('١٢٫٥٠'), 12.5);
assert.equal(parseLocalizedNumber('0.5'), 0.5);
assert.equal(parseLocalizedNumber('.5'), 0.5);
assert.equal(parseLocalizedNumber(''), null);
assert.equal(parseLocalizedNumber('.'), null);

console.log('numericInput.spec.ts: OK');
