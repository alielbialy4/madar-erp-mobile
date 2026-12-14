export type OfflineOwner = {
  userId: number | null;
  tenantSlug: string | null;
};

/** Fail closed when a persisted financial row cannot be tied to this session. */
export function isOfflineRecordOwnedBy(
  record: { owner_user_id?: number | null; owner_tenant_slug?: string | null },
  owner: OfflineOwner,
  legacyOwnerUserId?: number | null,
): boolean {
  if (owner.userId == null) return false;
  const recordUserId = record.owner_user_id ?? legacyOwnerUserId ?? null;
  if (recordUserId == null || Number(recordUserId) !== owner.userId) return false;

  const recordTenant = record.owner_tenant_slug?.trim().toLowerCase() || null;
  const currentTenant = owner.tenantSlug?.trim().toLowerCase() || null;
  if (recordTenant && currentTenant) return recordTenant === currentTenant;
  // A user ID can be reused by different tenants. Missing tenant scope is
  // acceptable only when both sides are genuinely unscoped legacy data.
  return recordTenant === currentTenant;
}
