import type { ReportFilterKey } from '@/reports/types';

/**
 * Normalizes filter key lists into a sorted primitive key so inline array
 * literals like `['warehouse']` never retrigger effects across renders.
 */
export function serializeReportFilterKeys(keys: readonly ReportFilterKey[]): string {
  return [...new Set(keys)].sort().join('|');
}
