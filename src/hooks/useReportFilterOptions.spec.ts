import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serializeReportFilterKeys } from './reportFilterKeySignature';

assert.equal(serializeReportFilterKeys(['warehouse']), 'warehouse');
assert.equal(
  serializeReportFilterKeys(['warehouse', 'category', 'warehouse']),
  'category|warehouse',
);

const hookSource = readFileSync(resolve(__dirname, 'useReportFilterOptions.ts'), 'utf8');
assert.match(hookSource, /useEffect\([\s\S]*?\[keySignature\]\)/);
assert.doesNotMatch(hookSource, /\[needs\]/);

console.log('useReportFilterOptions.spec.ts: OK');
