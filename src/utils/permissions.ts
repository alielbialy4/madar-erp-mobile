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

export function hasAllPermissions(user: User | null | undefined, permissions?: string[]): boolean {
  if (!permissions || permissions.length === 0) return true;
  return permissions.every((perm) => hasPermission(user, perm));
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

export type DashboardBranchMode = 'operations' | 'cashier' | 'shortcuts';

export function getDashboardBranchMode(
  canAccessBranchOperational: boolean,
  isCashier: boolean,
): DashboardBranchMode {
  if (canAccessBranchOperational) return 'operations';
  return isCashier ? 'cashier' : 'shortcuts';
}

export function hasFeature(user: User | null | undefined, feature?: string): boolean {
  if (!feature) return true;
  if (!user) return false;
  if (feature === 'intelligence') return true;
  // Tenant owners have unrestricted RBAC permissions (Backend User::isSuperAdmin() === true),
  // but remain bound by the tenant's SaaS subscription plan (EnsureTenantFeatureEnabled).
  const normalizedRoles = (user.roles ?? []).map((r) => r.toLowerCase().trim());
  const isOwnerOnly = normalizedRoles.includes('owner') && !normalizedRoles.includes('super admin');
  if (user.is_super_admin && !isOwnerOnly) return true;
  const plan = user.plan_access;
  if (!plan) return true;
  if (plan.can_operate === false) return false;
  const configuredFeatures = [plan.features, plan.enabled_features].filter((value) => value != null);
  if (configuredFeatures.some((value) => !Array.isArray(value) && typeof value !== 'object')) return false;

  const featureMaps = configuredFeatures.filter(
    (value): value is Record<string, boolean> => !Array.isArray(value),
  );
  for (const featureMap of featureMaps) {
    if (Object.prototype.hasOwnProperty.call(featureMap, feature)) {
      return featureMap[feature] === true;
    }
  }

  const featureLists = configuredFeatures.filter((value): value is string[] => Array.isArray(value));
  if (
    featureLists.every((features) => features.length === 0) &&
    featureMaps.every((features) => Object.keys(features).length === 0)
  ) {
    return true;
  }
  return featureLists.some((features) => features.includes(feature));
}
