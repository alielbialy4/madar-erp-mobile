import type { SalePayload } from '@/types/api';

/**
 * Bind the signed policy proof to the immutable offline receipt. Call only from
 * the offline persistence path; online checkout must use current server policy.
 */
export function stampServiceChargePolicySnapshot(
  payload: SalePayload,
  snapshot: string | null | undefined,
): SalePayload {
  if (typeof snapshot !== 'string' || snapshot.trim() === '') return { ...payload };
  return { ...payload, service_charge_policy_snapshot: snapshot };
}
