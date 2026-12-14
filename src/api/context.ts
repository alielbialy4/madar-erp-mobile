export class StaleContextError extends Error {
  code = 'STALE_CONTEXT' as const;
  constructor(message = 'Stale response ignored due to tenant, branch, or session change.') {
    super(message);
    this.name = 'StaleContextError';
  }
}

export function normalizeBranchId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (!trimmed || trimmed === 'all' || trimmed === 'null' || trimmed === 'undefined') {
    return null;
  }
  return trimmed;
}
