export type ShiftLike = {
  shift_no?: number | string | null;
  branch?: { name?: string | null } | null;
};

export function formatShiftLabel(
  shift?: ShiftLike | null,
  fallbackShiftId?: string | null,
  fallbackBranchName?: string | null,
): string {
  const branchName = shift?.branch?.name ?? fallbackBranchName ?? null;
  const shiftNo = shift?.shift_no;

  if (branchName && shiftNo != null && String(shiftNo).trim() !== '') {
    return `\u2068${branchName}\u2069\u200F · \u200Fوردية \u2066#${shiftNo}\u2069`;
  }
  if (shiftNo != null && String(shiftNo).trim() !== '') {
    return `وردية \u2066#${shiftNo}\u2069`;
  }
  if (fallbackShiftId) {
    return `\u2066#${String(fallbackShiftId).slice(-6).toUpperCase()}\u2069`;
  }
  return '—';
}
