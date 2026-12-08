import { create } from 'zustand';
import type { AuthSession, User } from '@/types/api';
import { authAPI } from '@/api/auth';
import { tenantAPI } from '@/api/tenant';
import { setUnauthorizedHandler } from '@/api/client';
import { secureGet, secureSet, storageKeys, storageSet } from '@/services/storage';
import { clearLocalSessionData } from '@/services/session/clearLocalSessionData';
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
  logout: () => Promise<void>;
  clearLocalSession: () => Promise<void>;
};

let sessionEpoch = 0;
let storageQueue: Promise<void> = Promise.resolve();

function enqueueSessionStorage<T>(task: () => Promise<T>): Promise<T> {
  const run = storageQueue.then(task, task);
  storageQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function persistSession(session: AuthSession, expectedEpoch: number): Promise<boolean> {
  return enqueueSessionStorage(async () => {
    if (expectedEpoch !== sessionEpoch) return false;
    await secureSet(storageKeys.authSession, session);
    if (expectedEpoch !== sessionEpoch) {
      await clearLocalSessionData();
      return false;
    }
    await storageSet(storageKeys.cachedUser, session.user);
    if (session.tenant_slug && expectedEpoch === sessionEpoch) {
      await storageSet(storageKeys.tenantSlug, session.tenant_slug);
    }
    return expectedEpoch === sessionEpoch;
  });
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
      const epoch = ++sessionEpoch;
      set({ bootstrapping: true });
      const session = await secureGet<AuthSession>(storageKeys.authSession);
      if (epoch !== sessionEpoch) return;
      if (!session?.token) {
        set({ bootstrapping: false, token: null, user: null });
        return;
      }
      set({ token: session.token, user: session.user, tenantSlug: session.tenant_slug ?? null });
      await useBranchStore.getState().bootstrap(session.user);
      if (epoch !== sessionEpoch) return;
      void refreshTenantThemeColor();
      try {
        await get().refreshMe();
      } catch {
        if (epoch === sessionEpoch) {
          set({ bootstrapping: false });
        }
      }
    },

    login: async ({ email, password, tenant_slug }) => {
      const epoch = ++sessionEpoch;
      set({ loading: true, error: null });
      try {
        await clearLocalSessionData();
        if (epoch !== sessionEpoch) return false;
        set({ token: null, user: null, tenantSlug: null });
        const slug = tenant_slug?.trim();
        if (slug) await storageSet(storageKeys.tenantSlug, slug);
        const cleanEmail = email.trim();
        const response = await authAPI.login(
          {
            email: cleanEmail,
            password,
          },
          slug ? { 'X-Tenant-Slug': slug } : undefined,
        );
        if (epoch !== sessionEpoch) return false;
        const token = response.data?.token;
        const user = response.data?.user;
        if (!token || !user) throw new Error(response.message || 'تعذر تسجيل الدخول');
        const session: AuthSession = { token, user, tenant_slug: slug || undefined };
        const persisted = await persistSession(session, epoch);
        if (!persisted || epoch !== sessionEpoch) return false;
        set({ token, user, tenantSlug: slug || null, loading: false });
        await useBranchStore.getState().bootstrap(user);
        void refreshTenantThemeColor();
        return true;
      } catch (error) {
        if (epoch !== sessionEpoch) return false;
        const normalized = normalizeApiError(error);
        set({ loading: false, error: normalized.message });
        return false;
      }
    },

    refreshMe: async () => {
      const epoch = sessionEpoch;
      const token = get().token;
      if (!token) return;
      const response = await authAPI.me();
      if (epoch !== sessionEpoch || get().token !== token) return;
      const user = response.data?.user;
      if (user) {
        const session: AuthSession = { token, user, tenant_slug: get().tenantSlug ?? undefined };
        const persisted = await persistSession(session, epoch);
        if (!persisted || epoch !== sessionEpoch || get().token !== token) return;
        set({ user, bootstrapping: false });
        await useBranchStore.getState().bootstrap(user);
      } else {
        set({ bootstrapping: false });
      }
    },

    logout: async () => {
      sessionEpoch += 1;
      await enqueueSessionStorage(() => clearLocalSessionData());
      set({ token: null, user: null, tenantSlug: null, loading: false, bootstrapping: false, error: null });
      try {
        await authAPI.logout();
      } catch {
        // Local logout remains source of truth when the revoke call fails.
      }
    },

    clearLocalSession: async () => {
      sessionEpoch += 1;
      await enqueueSessionStorage(() => clearLocalSessionData());
      set({ token: null, user: null, tenantSlug: null, loading: false, bootstrapping: false, error: null });
    },
  };
});
