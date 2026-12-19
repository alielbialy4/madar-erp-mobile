import { create } from 'zustand';
import type { AuthSession, User } from '@/types/api';
import { authAPI } from '@/api/auth';
import { tenantAPI } from '@/api/tenant';
import { env } from '@/config/env';
import { bumpSessionGeneration, cancelPendingPermissionRefresh, setUnauthorizedHandler } from '@/api/client';
import { secureGet, secureSet, storageKeys, storageSet } from '@/services/storage';
import { clearLocalSessionData } from '@/services/session/clearLocalSessionData';
import { setActiveOfflineOwner } from '@/services/offline/offlineOwnership';
import { normalizeApiError } from '@/utils/errors';
import { useBranchStore } from './branchStore';
import { useThemeStore } from './themeStore';

type LoginInput = {
  email: string;
  password: string;
  tenant_slug?: string;
};

type AuthState = {
  token: string | null;
  user: User | null;
  tenantSlug: string | null;
  bootstrapping: boolean;
  loading: boolean;
  error: string | null;
  bootstrap: () => Promise<void>;
  login: (input: LoginInput) => Promise<boolean>;
  refreshMe: () => Promise<void>;
  updateUser: (user: User) => Promise<void>;
  logout: () => Promise<void>;
  clearLocalSession: () => Promise<void>;
};

function resolveEffectiveTenantSlug(explicit?: string | null, user?: User | null): string | null {
  const fromExplicit = explicit?.trim();
  if (fromExplicit) return fromExplicit;
  const fromUser = (user as (User & { tenant_slug?: string | null; tenant?: { slug?: string | null } | null }) | null);
  const candidate = fromUser?.tenant_slug?.trim() || fromUser?.tenant?.slug?.trim() || env.defaultTenantSlug?.trim();
  return candidate || null;
}

function userBranchFingerprint(user: User | null): string {
  if (!user) return '';
  const roles = Array.isArray(user.roles) ? [...user.roles].sort().join(',') : '';
  const perms = Array.isArray(user.permissions) ? [...user.permissions].sort().join(',') : '';
  const branchId = (user as User & { branch_id?: string | null }).branch_id ?? '';
  return `${user.id}|${branchId}|${roles}|${perms}`;
}

async function persistSession(session: AuthSession): Promise<void> {
  await secureSet(storageKeys.authSession, session);
  await storageSet(storageKeys.cachedUser, session.user);
  if (session.tenant_slug) {
    await storageSet(storageKeys.tenantSlug, session.tenant_slug);
  }
}

async function refreshTenantThemeColor(): Promise<void> {
  try {
    const response = await tenantAPI.getTheme();
    const primary = String((response.data as { primary_hex?: string | null } | undefined)?.primary_hex ?? '').trim();
    if (/^#([0-9a-fA-F]{6})$/.test(primary)) {
      useThemeStore.getState().setPrimaryHex(primary);
    }
  } catch {
    // Theme color is cosmetic; auth/bootstrap should never fail because it cannot load.
  }
}

setActiveOfflineOwner(null);

let clearSessionInFlight: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => {
  setUnauthorizedHandler(async () => {
    await get().clearLocalSession();
  });

  return {
    token: null,
    user: null,
    tenantSlug: null,
    bootstrapping: true,
    loading: false,
    error: null,

    bootstrap: async () => {
      set({ bootstrapping: true });
      const session = await secureGet<AuthSession>(storageKeys.authSession);
      if (!session?.token) {
        set({ bootstrapping: false, token: null, user: null });
        return;
      }
      const effectiveSlug = resolveEffectiveTenantSlug(session.tenant_slug, session.user);
      set({ token: session.token, user: session.user, tenantSlug: effectiveSlug });
      void refreshTenantThemeColor();
      const prevFingerprint = userBranchFingerprint(session.user);
      // PERF-007: Run branch bootstrap (/api/branches) and /api/auth/me concurrently while
      // keeping bootstrapping=true until both settle so zero auth/branch checks are skipped.
      await Promise.allSettled([
        useBranchStore.getState().bootstrap(session.user),
        (async () => {
          const token = get().token;
          if (!token) return;
          const response = await authAPI.me();
          if (get().token !== token) return;
          const user = response.data?.user;
          if (!user) return;
          const nextSlug = resolveEffectiveTenantSlug(get().tenantSlug, user);
          const nextSession: AuthSession = { token, user, tenant_slug: nextSlug ?? undefined };
          await persistSession(nextSession);
          if (get().token !== token) return;
          set({ user, tenantSlug: nextSlug });
        })(),
      ]);
      const latestUser = get().user;
      if (get().token === session.token && latestUser && userBranchFingerprint(latestUser) !== prevFingerprint) {
        await useBranchStore.getState().bootstrap(latestUser);
      }
      set({ bootstrapping: false });
    },

    login: async ({ email, password, tenant_slug }) => {
      set({ loading: true, error: null });
      try {
        bumpSessionGeneration();
        await clearLocalSessionData();
        set({ token: null, user: null, tenantSlug: null });
        const slug = tenant_slug?.trim() || env.defaultTenantSlug?.trim() || '';
        if (slug) await storageSet(storageKeys.tenantSlug, slug);
        const cleanEmail = email.trim();
        const response = await authAPI.login(
          {
            email: cleanEmail,
            password,
          },
          slug ? { 'X-Tenant-Slug': slug } : undefined,
        );
        const token = response.data?.token;
        const user = response.data?.user;
        if (!token || !user) throw new Error(response.message || 'تعذر تسجيل الدخول');
        const effectiveSlug = resolveEffectiveTenantSlug(slug, user);
        const session: AuthSession = { token, user, tenant_slug: effectiveSlug ?? undefined };
        await persistSession(session);
        set({ token, user, tenantSlug: effectiveSlug, loading: false, bootstrapping: true });
        await useBranchStore.getState().bootstrap(user);
        set({ bootstrapping: false });
        void import('./posStore').then(({ usePosStore }) => usePosStore.getState().refreshPendingOrders());
        void refreshTenantThemeColor();
        return true;
      } catch (error) {
        const normalized = normalizeApiError(error);
        set({ loading: false, error: normalized.message });
        return false;
      }
    },

    refreshMe: async () => {
      const token = get().token;
      if (!token) return;
      const prevUser = get().user;
      const response = await authAPI.me();
      if (get().token !== token) return;
      const user = response.data?.user;
      if (user) {
        const effectiveSlug = resolveEffectiveTenantSlug(get().tenantSlug, user);
        const session: AuthSession = { token, user, tenant_slug: effectiveSlug ?? undefined };
        await persistSession(session);
        if (get().token !== token) return;
        const alreadyHasBranches = useBranchStore.getState().branches.length > 0;
        const scopeChanged = userBranchFingerprint(prevUser) !== userBranchFingerprint(user);
        set({ user, tenantSlug: effectiveSlug, bootstrapping: false });
        // Avoid redundant cold-start branchStore.bootstrap() when session user & branches already loaded (PERF-007).
        if (!alreadyHasBranches || scopeChanged) {
          await useBranchStore.getState().bootstrap(user);
        }
      } else {
        set({ bootstrapping: false });
      }
    },

    updateUser: async (user: User) => {
      const token = get().token;
      if (!token) return;
      const session: AuthSession = { token, user, tenant_slug: get().tenantSlug ?? undefined };
      await persistSession(session);
      if (get().token !== token) return;
      set({ user });
    },

    logout: async () => {
      set({ loading: true });
      try {
        await authAPI.logout();
      } catch {
        // Local logout remains source of truth when the revoke call fails.
      } finally {
        await get().clearLocalSession();
      }
    },

    clearLocalSession: async () => {
      if (!clearSessionInFlight) {
        clearSessionInFlight = (async () => {
          bumpSessionGeneration();
          cancelPendingPermissionRefresh();
          setActiveOfflineOwner(null);
          await clearLocalSessionData();
          set({ token: null, user: null, tenantSlug: null, loading: false, bootstrapping: false, error: null });
        })().finally(() => {
          clearSessionInFlight = null;
        });
      }
      await clearSessionInFlight;
    },
  };
});

useAuthStore.subscribe((state) => {
  if (state.token && state.user) {
    setActiveOfflineOwner({
      tenantSlug: state.tenantSlug,
      userId: state.user.id,
    });
  } else {
    setActiveOfflineOwner(null);
  }
});
