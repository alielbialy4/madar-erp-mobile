import type { User } from '@/types/api';

const unrestrictedRoles = ['Super Admin', 'owner'] as const;

export function hasPermission(user: User | null | undefined, permission?: string | string[]): boolean {
  if (!permission) return true;
  if (!user) return false;
  if (user.is_super_admin) return true;
  if (user.roles?.some((role) => unrestrictedRoles.includes(role as (typeof unrestrictedRoles)[number]))) return true;
  const wanted = Array.isArray(permission) ? permission : [permission];
  return wanted.some((item) => user.permissions?.includes(item));
}

export function hasRole(user: User | null | undefined, roles: string[]): boolean {
  if (!user) return false;
  if (user.is_super_admin) return true;
  const normalized = (user.roles ?? []).map((r) => r.toLowerCase().replace(/[\s-]+/g, '_'));
  return roles.some((role) => {
    const key = role.toLowerCase().replace(/[\s-]+/g, '_');
    return normalized.includes(key) || (user.roles ?? []).includes(role);
  });
}

/** Matches server-computed `UserBranchAccess::canUseGlobalView()` on login/me. */
export function canUseGlobalView(user: User | null | undefined): boolean {
  return Boolean(user?.can_use_global_view);
}

export function canAccessBranchOperationalDashboard(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.is_super_admin) return true;
  return (
    hasPermission(user, 'access_admin_routes') ||
    hasRole(user, ['owner', 'partner', 'branch_manager'])
  );
}

export function normalizeFeatureList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  if (raw && typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => key);
  }
  return [];
}

export function hasFeature(user: User | null | undefined, feature?: string): boolean {
  if (!feature) return true;
  if (!user) return false;
  if (user.is_super_admin) return true;
  const plan = user.plan_access;
  if (!plan) return true;
  if (plan.can_operate === false) return false;
  const features = [
    ...normalizeFeatureList(plan.features),
    ...normalizeFeatureList(plan.enabled_features),
  ];
  if (features.length === 0) return true;
  return features.includes(feature);
}
