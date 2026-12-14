/**
 * Backend conflict actions are authoritative. Only retry a failed receipt
 * unchanged when the server explicitly permits that action.
 */
export function shouldRetryOfflineConflict(
  conflictCode: string | null | undefined,
  allowedActions: string[] | null | undefined,
): boolean {
  if (!conflictCode) return true;
  return Array.isArray(allowedActions) && allowedActions.includes('retry_unchanged');
}
