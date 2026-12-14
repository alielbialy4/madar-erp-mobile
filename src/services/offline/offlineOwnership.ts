export type OfflineOwnerScope = {
  tenantSlug: string | null;
  userId: number | null;
};

let ownerInitialized = false;
let currentOwner: OfflineOwnerScope = { tenantSlug: null, userId: null };

export function normalizeTenantSlug(slug?: string | null): string | null {
  if (typeof slug !== 'string') return null;
  const trimmed = slug.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeUserId(userId?: number | string | null): number | null {
  if (userId == null || userId === '') return null;
  const n = Number(userId);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null;
}

export function setActiveOfflineOwner(
  owner: { tenantSlug?: string | null; userId?: number | string | null } | null,
): void {
  ownerInitialized = true;
  if (!owner) {
    currentOwner = { tenantSlug: null, userId: null };
    return;
  }
  currentOwner = {
    tenantSlug: normalizeTenantSlug(owner.tenantSlug),
    userId: normalizeUserId(owner.userId),
  };
}

export function resetOfflineOwnerTrackingForTests(): void {
  ownerInitialized = false;
  currentOwner = { tenantSlug: null, userId: null };
}

export function isOfflineOwnerInitialized(): boolean {
  return ownerInitialized;
}

export function getActiveOfflineOwner(): OfflineOwnerScope {
  return { ...currentOwner };
}

export function stampOfflineOwnerFields(explicit?: {
  tenantSlug?: string | null;
  cashierId?: number | string | null;
  userId?: number | string | null;
}): {
  tenant_slug: string | null;
  cashier_id: number | null;
  user_id: number | null;
} {
  const tenantSlug = normalizeTenantSlug(explicit?.tenantSlug) ?? currentOwner.tenantSlug;
  const userId =
    normalizeUserId(explicit?.cashierId ?? explicit?.userId) ?? currentOwner.userId;
  return {
    tenant_slug: tenantSlug,
    cashier_id: userId,
    user_id: userId,
  };
}

export function recordMatchesOfflineOwner(
  record: {
    tenant_slug?: string | null;
    tenantId?: string | null;
    cashier_id?: number | string | null;
    user_id?: number | string | null;
  },
  explicitOwner?: OfflineOwnerScope | null,
): boolean {
  const owner = explicitOwner ?? currentOwner;
  if (!explicitOwner && !ownerInitialized) {
    return true;
  }
  if (!owner.tenantSlug || owner.userId == null) {
    return false;
  }
  const recTenant = normalizeTenantSlug(record.tenant_slug ?? record.tenantId);
  const recUser = normalizeUserId(record.cashier_id ?? record.user_id);
  if (!recTenant || recUser == null) {
    return false;
  }
  return recTenant === owner.tenantSlug && recUser === owner.userId;
}
