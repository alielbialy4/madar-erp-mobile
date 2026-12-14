import type { ActiveShift, PosCatalog } from '@/types/api';

export type CachedActiveShiftRecord = {
  tenant_slug: string | null;
  branch_id: string;
  shift: ActiveShift;
  saved_at: string;
};

/**
 * Only transport/offline failures should fall back to the cached open shift.
 * Valid empty responses (shift closed) or HTTP 4xx auth/permission errors must clear it.
 */
export function shouldUseOfflineShiftFallback(isOnline: boolean, errorStatus?: number): boolean {
  if (!isOnline) return true;
  return errorStatus == null;
}

/**
 * Resolves a cached active shift strictly matching the active tenant and branch,
 * falling back to the branch-scoped cached catalog's open_shift snapshot when present.
 */
export function resolveCachedActiveShiftRecord(params: {
  record: CachedActiveShiftRecord | null;
  catalogMeta?: { branch_id?: string | null; catalog?: PosCatalog | null } | null;
  branchId: string;
  tenantSlug?: string | null;
}): ActiveShift | null {
  const { record, catalogMeta, branchId, tenantSlug } = params;
  if (record?.shift?.id && record.branch_id === branchId) {
    if (!tenantSlug || !record.tenant_slug || record.tenant_slug === tenantSlug) {
      return record.shift;
    }
  }
  if (catalogMeta?.branch_id === branchId && catalogMeta.catalog?.open_shift?.id) {
    return catalogMeta.catalog.open_shift;
  }
  return null;
}
