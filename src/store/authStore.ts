import { create } from 'zustand';
import type { AuthSession, User } from '@/types/api';
import { authAPI } from '@/api/auth';
import { tenantAPI } from '@/api/tenant';
import { setUnauthorizedHandler } from '@/api/client';
import { storageKeys, withStorageTransaction } from '@/services/storage';
import { clearLocalSessionData } from '@/services/session/clearLocalSessionData';
import { activateSessionCredentials, beginSessionTransition, getSessionGeneration } from '@/services/session/generation';
import { normalizeApiError } from '@/utils/errors';
import { setAppTimezone } from '@/utils/format';
import { useBranchStore } from './branchStore';
import { useThemeStore } from './themeStore';

function syncTenantTimezone(payload?: unknown, user?: User | null): void {
  const rec = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  const tenantObj =
    (rec?.tenant && typeof rec.tenant === 'object' ? (rec.tenant as Record<string, unknown>) : null) ??
    ((user as unknown as { tenant?: Record<string, unknown> } | null)?.tenant ?? null);
  const tz = typeof tenantObj?.timezone === 'string' ? tenantObj.timezone.trim() : '';
  if (tz) setAppTimezone(tz);
}

type LoginInput = {
  email?: string;
  phone?: string;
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
  refreshMe: (options?: { skipBranchBootstrap?: boolean }) => Promise<void>;
  logout: () => Promise<void>;
  clearLocalSession: (expectedGeneration?: number) => Promise<void>;
};

async function persistSession(
  session: AuthSession,
  expectedEpoch: number,
  options: { clearCredentialOnFailure?: boolean } = {},
): Promise<boolean> {
  return withStorageTransaction(async (storage) => {
    if (expectedEpoch !== getSessionGeneration()) return false;
    try {
      // Commit the credential last so a partial metadata write can never create a restorable login.
      await storage.set(storageKeys.cachedUser, session.user);
      if (session.tenant_slug) await storage.set(storageKeys.tenantSlug, session.tenant_slug);
      else await storage.delete(storageKeys.tenantSlug);
      if (expectedEpoch !== getSessionGeneration()) return false;
      if (options.clearCredentialOnFailure) await storage.set(storageKeys.authSessionInvalidated, true);
      await storage.secureSet(storageKeys.authSession, session);
      if (expectedEpoch !== getSessionGeneration()) {
        await storage.secureDelete(storageKeys.authSession);
        return false;
      }
      if (options.clearCredentialOnFailure) {
        await storage.delete(storageKeys.authSessionInvalidated);
        if (expectedEpoch !== getSessionGeneration()) {
          await storage.set(storageKeys.authSessionInvalidated, true);
          await storage.secureDelete(storageKeys.authSession);
          return false;
        }
      }
      return true;
    } catch (error) {
      // A login starts from a cleared session. Remove any token written by this transaction
      // before allowing a later bootstrap to see it; keep the original storage error visible.
      if (options.clearCredentialOnFailure) {
        try {
          await storage.set(storageKeys.authSessionInvalidated, true);
        } catch {
          // Continue attempting secure credential removal even if the tombstone store is unavailable.
        }
        try {
          await storage.secureDelete(storageKeys.authSession);
        } catch {
          // The caller still fails closed in memory; cleanup errors must not mask the root cause.
        }
      }
      throw error;
    }
  });
}

function canReadTenantTheme(user?: { is_super_admin?: boolean; roles?: unknown[] } | null): boolean {
  if (!user) return false;
  if (user.is_super_admin) return true;
  if (!Array.isArray(user.roles)) return false;
  return user.roles.some((r) => {
    const name = typeof r === 'string' ? r : (r as { name?: string } | null)?.name ?? '';
    const lower = String(name).toLowerCase().trim();
    return lower === 'owner' || lower === 'super admin' || lower === 'super_admin';
  });
}

async function refreshTenantThemeColor(
  expectedGeneration: number,
  user?: { is_super_admin?: boolean; roles?: unknown[] } | null,
): Promise<void> {
  if (!canReadTenantTheme(user)) return;
  try {
    const response = await tenantAPI.getTheme();
    if (expectedGeneration !== getSessionGeneration()) return;
    const primary = String((response.data as { primary_hex?: string | null } | undefined)?.primary_hex ?? '').trim();
    if (/^#([0-9a-fA-F]{6})$/.test(primary)) {
      useThemeStore.getState().setPrimaryHex(primary);
    }
  } catch {
    // Theme color is cosmetic; auth/bootstrap should never fail because it cannot load.
  }
}

export const useAuthStore = create<AuthState>((set, get) => {
  setUnauthorizedHandler(async (snapshot) => {
    await get().clearLocalSession(snapshot?.sessionGeneration);
  });

  return {
    token: null,
    user: null,
    tenantSlug: null,
    bootstrapping: true,
    loading: false,
    error: null,

    bootstrap: async () => {
      const epoch = beginSessionTransition();
      set({ bootstrapping: true, token: null, user: null, tenantSlug: null });
      let session: AuthSession | null;
      try {
        session = await withStorageTransaction(async (storage) => {
          const invalidated = await storage.get<boolean>(storageKeys.authSessionInvalidated);
          if (invalidated) {
            await storage.secureDelete(storageKeys.authSession);
            await storage.delete(storageKeys.authSessionInvalidated);
            return null;
          }
          return storage.secureGet<AuthSession>(storageKeys.authSession);
        });
      } catch {
        if (epoch === getSessionGeneration()) set({ bootstrapping: false });
        return;
      }
      if (epoch !== getSessionGeneration()) return;
      if (!session?.token) {
        set({ bootstrapping: false, token: null, user: null });
        return;
      }
      if (!activateSessionCredentials(epoch)) return;
      syncTenantTimezone(undefined, session.user);
      set({ token: session.token, user: session.user, tenantSlug: session.tenant_slug ?? null });
      await useBranchStore.getState().bootstrap(session.user);
      if (epoch !== getSessionGeneration()) return;
      void refreshTenantThemeColor(epoch, session.user);
      try {
        await get().refreshMe();
      } catch {
        if (epoch === getSessionGeneration()) {
          set({ bootstrapping: false });
        }
      }
    },

    login: async ({ email, phone, password, tenant_slug }) => {
      const epoch = beginSessionTransition();
      set({ token: null, user: null, tenantSlug: null, loading: true, error: null });
      try {
        await clearLocalSessionData(epoch);
        if (epoch !== getSessionGeneration()) return false;
        const slug = tenant_slug?.trim();
        await withStorageTransaction(async (storage) => {
          if (epoch !== getSessionGeneration()) return;
          if (slug) await storage.set(storageKeys.tenantSlug, slug);
          else await storage.delete(storageKeys.tenantSlug);
        });
        if (epoch !== getSessionGeneration()) return false;
        const cleanEmail = email?.trim();
        const cleanPhone = phone?.trim();
        const response = await authAPI.login(
          {
            ...(cleanEmail ? { email: cleanEmail } : {}),
            ...(cleanPhone ? { phone: cleanPhone } : {}),
            password,
          },
          slug ? { 'X-Tenant-Slug': slug } : undefined,
        );
        if (epoch !== getSessionGeneration()) return false;
        const token = response.data?.token;
        const user = response.data?.user;
        if (!token || !user) throw new Error(response.message || 'تعذر تسجيل الدخول');
        const session: AuthSession = { token, user, tenant_slug: slug || undefined };
        const persisted = await persistSession(session, epoch, { clearCredentialOnFailure: true });
        if (!persisted || !activateSessionCredentials(epoch) || epoch !== getSessionGeneration()) return false;
        syncTenantTimezone(response.data, user);
        set({ token, user, tenantSlug: slug || null, loading: false });
        await useBranchStore.getState().bootstrap(user);
        void refreshTenantThemeColor(epoch, user);
        return true;
      } catch (error) {
        if (epoch !== getSessionGeneration()) return false;
        const normalized = normalizeApiError(error);
        set({ loading: false, error: normalized.message });
        return false;
      }
    },

    refreshMe: async (options) => {
      const epoch = getSessionGeneration();
      const token = get().token;
      if (!token) return;
      const response = await authAPI.me();
      if (epoch !== getSessionGeneration() || get().token !== token) return;
      const user = response.data?.user;
      if (user) {
        syncTenantTimezone(response.data, user);
        const session: AuthSession = { token, user, tenant_slug: get().tenantSlug ?? undefined };
        const persisted = await persistSession(session, epoch);
        if (!persisted || epoch !== getSessionGeneration() || get().token !== token) return;
        set({ user, bootstrapping: false });
        if (!options?.skipBranchBootstrap) {
          await useBranchStore.getState().bootstrap(user);
        }
      } else {
        set({ bootstrapping: false });
      }
    },

    logout: async () => {
      const previous = get();
      const oldToken = previous.token;
      const oldTenantSlug = previous.tenantSlug;
      const logoutGeneration = beginSessionTransition();
      set({ token: null, user: null, tenantSlug: null, loading: false, bootstrapping: false, error: null });
      let cleanupError: unknown;
      try {
        await clearLocalSessionData(logoutGeneration);
      } catch (error) {
        cleanupError = error;
      }
      if (oldToken) {
        // Revocation uses the captured old identity even if local cleanup failed or a new login began.
        await Promise.race([
          authAPI.logout({ token: oldToken, tenantSlug: oldTenantSlug }).catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, 2500)),
        ]);
      }
      if (cleanupError) throw cleanupError;
    },

    clearLocalSession: async (expectedGeneration) => {
      if (expectedGeneration !== undefined && expectedGeneration !== getSessionGeneration()) return;
      beginSessionTransition();
      set({ token: null, user: null, tenantSlug: null, loading: false, bootstrapping: false, error: null });
      await clearLocalSessionData(getSessionGeneration());
    },
  };
});
