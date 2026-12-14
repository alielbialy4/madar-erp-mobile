export type PrintSequenceMode = 'branch_continuous' | 'wrap_from_one' | 'manual_start';

export function parsePrintSequenceMode(raw: unknown): PrintSequenceMode {
  if (raw === 'wrap_from_one' || raw === 'manual_start') return raw;
  return 'branch_continuous';
}

export function isPrintSequenceOptIn(mode: PrintSequenceMode): boolean {
  return mode === 'wrap_from_one' || mode === 'manual_start';
}

/** Pure next-sequence math mirroring web `allocateNextPrintSequence`. */
export function computeNextPrintSequence(
  last: number,
  maxCap: number | null,
  start: number | null,
): number {
  if (start != null) {
    return maxCap != null && last + 1 > maxCap ? start : last + 1;
  }
  if (maxCap != null) {
    return (last % maxCap) + 1;
  }
  return last + 1;
}

/** Mirrors web kitchenPrintSequenceMapKey for opt-in kitchen numbering scopes. */
export function kitchenPrintSequenceMapKey(
  branchId: string,
  mode: PrintSequenceMode,
  ids: { registerId?: string | null; shiftId?: string | null },
): string {
  if (!isPrintSequenceOptIn(mode)) return branchId;
  if (ids.registerId) return `${branchId}:register:${ids.registerId}`;
  if (ids.shiftId) return `${branchId}:shift:${ids.shiftId}`;
  return branchId;
}
