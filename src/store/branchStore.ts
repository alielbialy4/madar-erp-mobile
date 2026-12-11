import { create } from 'zustand';
import type { Branch, User } from '@/types/api';
import { branchesAPI } from '@/api/branches';
import { storageKeys, withStorageTransaction } from '@/services/storage';
import { advanceBranchGeneration, beginBranchContextTransition, completeBranchContextTransition, getBranchGeneration, getSessionGeneration } from '@/services/session/generation';
import { canUseGlobalView } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';

type ViewMode = 'branch' | 'global';

type BranchState = {
  branches: Branch[];
  activeBranch: Branch | null;
  viewMode: ViewMode;
  loading: boolean;
  contextReady: boolean;
  contextError: string | null;
  bootstrap: (user?: User | null) => Promise<void>;
  loadBranches: (preferredBranchId?: string | null) => Promise<void>;
  switchBranch: (branchId: string | null) => Promise<void>;
  clear: () => void;
};

let autoSingleBranchBootstrapped = false;
let branchEpoch = 0;
let branchLoadEpoch = 0;
let branchSwitchIntentEpoch = 0;
const pendingBranchSwitchesBySession = new Map<number, number>();
const branchSwitchQueuesBySession = new Map<number, Promise<void>>();

function pendingBranchSwitches(sessionGeneration: number): number {
  // Old, hung network calls must never block branch initialization in a replacement session.
  for (const generation of pendingBranchSwitchesBySession.keys()) {
    if (generation !== getSessionGeneration()) pendingBranchSwitchesBySession.delete(generation);
  }
  for (const generation of branchSwitchQueuesBySession.keys()) {
    if (generation !== getSessionGeneration()) branchSwitchQueuesBySession.delete(generation);
  }
  return pendingBranchSwitchesBySession.get(sessionGeneration) ?? 0;
}

function changePendingBranchSwitches(sessionGeneration: number, delta: 1 | -1): void {
  const next = Math.max(0, (pendingBranchSwitchesBySession.get(sessionGeneration) ?? 0) + delta);
  if (next === 0) pendingBranchSwitchesBySession.delete(sessionGeneration);
  else pendingBranchSwitchesBySession.set(sessionGeneration, next);
}

function branchSwitchQueueFor(sessionGeneration: number): Promise<void> {
  for (const generation of branchSwitchQueuesBySession.keys()) {
    if (generation !== getSessionGeneration()) branchSwitchQueuesBySession.delete(generation);
  }
  return branchSwitchQueuesBySession.get(sessionGeneration) ?? Promise.resolve();
}

const isCurrentBranchOperation = (operation: number, sessionGeneration: number) =>
  operation === branchEpoch && sessionGeneration === getSessionGeneration();

/** Mirrors front `readInitialViewMode()` in branchSlice. */
async function readInitialBranchContext(): Promise<{ mode: ViewMode; branch: Branch | null }> {
  return withStorageTransaction(async (storage) => {
    const storedMode = await storage.get<ViewMode>(storageKeys.branchViewMode);
    const storedBranch = await storage.get<Branch>(storageKeys.activeBranch);
    return {
      mode: storedMode === 'global' || storedMode === 'branch' ? storedMode : (storedBranch ? 'branch' : 'global'),
      branch: storedBranch,
    };
  });
}

/** Mirrors front BranchSwitcher auto-select for single-branch users without global access. */
async function maybeAutoSelectSingleBranch(
  user: User | null | undefined,
  get: () => BranchState,
  switchBranch: (branchId: string | null) => Promise<void>,
): Promise<void> {
  if (autoSingleBranchBootstrapped) return;
  const { viewMode, branches, loading } = get();
  if (loading || canUseGlobalView(user)) return;
  if (viewMode !== 'global' || branches.length !== 1) return;
  autoSingleBranchBootstrapped = true;
  try {
    await switchBranch(branches[0].id);
  } catch {
    autoSingleBranchBootstrapped = false;
  }
}

export const useBranchStore = create<BranchState>((set, get) => ({
  branches: [],
  activeBranch: null,
  viewMode: 'branch',
  loading: false,
  contextReady: false,
  contextError: null,

  bootstrap: async (user) => {
    const sessionGeneration = getSessionGeneration();
    if (pendingBranchSwitches(sessionGeneration) > 0) {
      await branchSwitchQueueFor(sessionGeneration);
      if (sessionGeneration !== getSessionGeneration()) return;
      return get().bootstrap(user);
    }
    const operation = ++branchEpoch;
    beginBranchContextTransition();
    autoSingleBranchBootstrapped = false;
    set({ loading: true, contextReady: false, contextError: null });

    const initial = await readInitialBranchContext();
    if (!isCurrentBranchOperation(operation, sessionGeneration)) return;

    let nextMode: ViewMode = initial.mode;
    let preferredBranchId: string | null = initial.branch?.id ?? user?.current_branch?.id ?? null;
    if (initial.mode === 'global' && canUseGlobalView(user)) {
      nextMode = 'global';
    } else {
      nextMode = 'branch';
      preferredBranchId = initial.branch?.id ?? user?.current_branch?.id ?? null;
    }

    const persisted = await withStorageTransaction(async (storage) => {
      if (!isCurrentBranchOperation(operation, sessionGeneration)) return false;
      await storage.set(storageKeys.branchViewMode, nextMode);
      return true;
    });
    if (!persisted || !isCurrentBranchOperation(operation, sessionGeneration)) return;
    set({ viewMode: nextMode, activeBranch: null });

    await get().loadBranches(preferredBranchId);
    if (sessionGeneration !== getSessionGeneration()) return;
    await maybeAutoSelectSingleBranch(user, get, (branchId) => get().switchBranch(branchId));
    if (sessionGeneration !== getSessionGeneration()) return;

    const active = get().activeBranch;
    if (active?.id) {
      const generation = getSessionGeneration();
      try {
        const { migrateLegacyProfilesToBranch, migratePrinterEncodingV2 } = await import(
          '@/services/printing/printerProfiles'
        );
        if (generation !== getSessionGeneration() || get().activeBranch?.id !== active.id) return;
        await migrateLegacyProfilesToBranch(active.id);
        if (generation !== getSessionGeneration() || get().activeBranch?.id !== active.id) return;
        await migratePrinterEncodingV2();
      } catch {
        /* ignore — migration is best-effort */
      }
    }
  },

  loadBranches: async (preferredBranchId) => {
    // Wait for same-session switches, then derive selection from the committed branch state.
    const sessionGeneration = getSessionGeneration();
    if (pendingBranchSwitches(sessionGeneration) > 0) {
      await branchSwitchQueueFor(sessionGeneration);
      if (sessionGeneration !== getSessionGeneration()) return;
      const latestContext = await readInitialBranchContext();
      if (sessionGeneration !== getSessionGeneration()) return;
      if (get().viewMode !== latestContext.mode) set({ viewMode: latestContext.mode, activeBranch: null });
      const latestBranchId = latestContext.mode === 'branch'
        ? latestContext.branch?.id ?? get().activeBranch?.id ?? preferredBranchId
        : null;
      return get().loadBranches(latestBranchId);
    }
    const switchIntentAtStart = branchSwitchIntentEpoch;
    const previouslySelectedBranchId = get().activeBranch?.id ?? null;
    beginBranchContextTransition();
    const operation = branchEpoch;
    const request = ++branchLoadEpoch;
    set({ activeBranch: null, loading: true, contextReady: false, contextError: null });
    try {
      const response = await branchesAPI.listAccessible();
      if (
        !isCurrentBranchOperation(operation, sessionGeneration) ||
        request !== branchLoadEpoch ||
        switchIntentAtStart !== branchSwitchIntentEpoch ||
        pendingBranchSwitches(sessionGeneration) > 0
      ) return;
      const branches = response.data?.branches ?? [];
      const state = get();
      let activeBranch: Branch | null = null;
      let viewMode: ViewMode = state.viewMode;
      if (state.viewMode === 'global') {
        activeBranch = null;
      } else {
        const wantedId = preferredBranchId ?? previouslySelectedBranchId;
        activeBranch = (wantedId ? branches.find((branch) => branch.id === wantedId) : undefined) ?? branches[0] ?? null;
        viewMode = 'branch';
      }

      const contextChanged = (state.activeBranch?.id ?? null) !== (activeBranch?.id ?? null) || state.viewMode !== viewMode;
      if (contextChanged) advanceBranchGeneration();
      const committed = await withStorageTransaction(async (storage) => {
        if (
          !isCurrentBranchOperation(operation, sessionGeneration) ||
          request !== branchLoadEpoch ||
          switchIntentAtStart !== branchSwitchIntentEpoch ||
          pendingBranchSwitches(sessionGeneration) > 0
        ) return false;
        if (viewMode === 'global' || !activeBranch) await storage.delete(storageKeys.activeBranch);
        else await storage.set(storageKeys.activeBranch, activeBranch);
        await storage.set(storageKeys.branchViewMode, viewMode);
        set({ branches, activeBranch, viewMode, loading: false });
        return true;
      });
      if (!committed) return;
      // A branch-scoped session with no currently authorized branch must stay fail-closed.
      // Global mode is usable without a selected branch; branch mode is not.
      if (viewMode === 'global' || activeBranch) {
        if (completeBranchContextTransition(getBranchGeneration())) set({ contextReady: true });
      }
    } catch (error) {
      const normalized = normalizeApiError(error);
      let offlineFallbackBranch: Branch | null = null;
      const isNetworkOrServerOutage = !normalized.status || normalized.status >= 500;
      if (isNetworkOrServerOutage && get().viewMode === 'branch') {
        try {
          const stored = await readInitialBranchContext();
          const candidate =
            stored.branch && (!preferredBranchId || stored.branch.id === preferredBranchId)
              ? stored.branch
              : null;
          if (candidate?.id) {
            const { hasCachedCatalog } = await import('@/services/offline/catalogCache');
            if (await hasCachedCatalog(candidate.id)) {
              offlineFallbackBranch = candidate;
            }
          }
        } catch {
          offlineFallbackBranch = null;
        }
      }
      if (isCurrentBranchOperation(operation, sessionGeneration) && request === branchLoadEpoch) {
        set({
          ...(offlineFallbackBranch ? { activeBranch: offlineFallbackBranch, branches: [offlineFallbackBranch] } : {}),
          loading: false,
          contextReady: false,
          contextError: normalized.message,
        });
      }
    }
  },

  switchBranch: async (branchId) => {
    if (branchId !== null && !get().branches.some((branch) => branch.id === branchId)) {
      throw new Error('الفرع غير موجود ضمن الفروع المتاحة لحسابك.');
    }
    const operation = ++branchEpoch;
    branchLoadEpoch += 1;
    branchSwitchIntentEpoch += 1;
    const sessionGeneration = getSessionGeneration();
    changePendingBranchSwitches(sessionGeneration, 1);
    beginBranchContextTransition();
    set({ loading: true, contextReady: false, contextError: null });
    let requestStarted = false;
    const postSwitch: { refresh: (() => Promise<void>) | null } = { refresh: null };

    const previousQueue = branchSwitchQueueFor(sessionGeneration);
    let resolveQueueTail!: () => void;
    const queueTail = new Promise<void>((resolve) => { resolveQueueTail = resolve; });
    const run = previousQueue.then(async () => {
      if (!isCurrentBranchOperation(operation, sessionGeneration)) return;
      const [{ useAuthStore }] = await Promise.all([import('./authStore')]);
      const user = useAuthStore.getState().user;
      if (branchId === null && !canUseGlobalView(user)) {
        throw new Error('ليس لديك صلاحية لعرض جميع الفروع.');
      }
      if (branchId !== null && !get().branches.some((branch) => branch.id === branchId)) {
        throw new Error('الفرع غير موجود ضمن الفروع المتاحة لحسابك.');
      }

      requestStarted = true;
      await branchesAPI.switchCurrent(branchId);
      if (!isCurrentBranchOperation(operation, sessionGeneration)) return;
      const branch = branchId ? get().branches.find((item) => item.id === branchId) ?? null : null;
      if (branchId && !branch) throw new Error('لم يعد الفرع متاحًا لهذا الحساب.');

      const committed = await withStorageTransaction(async (storage) => {
        if (!isCurrentBranchOperation(operation, sessionGeneration)) return false;
        if (branchId === null) {
          await storage.set(storageKeys.branchViewMode, 'global');
          await storage.delete(storageKeys.activeBranch);
        } else {
          await storage.set(storageKeys.activeBranch, branch);
          await storage.set(storageKeys.branchViewMode, 'branch');
        }
        const readyGeneration = advanceBranchGeneration();
        const contextReady = completeBranchContextTransition(readyGeneration);
        set({ activeBranch: branch, viewMode: branchId === null ? 'global' : 'branch', loading: false, contextReady, contextError: null });
        return true;
      });
      if (!committed) return;

      postSwitch.refresh = () => useAuthStore.getState().refreshMe({ skipBranchBootstrap: true });
      const { onBranchScopeChanged } = await import('./branchScopeEffects');
      if (sessionGeneration === getSessionGeneration() && operation === branchEpoch) onBranchScopeChanged();
    });

    branchSwitchQueuesBySession.set(sessionGeneration, queueTail);
    try {
      await run;
    } catch (error) {
      if (isCurrentBranchOperation(operation, sessionGeneration)) {
        if (!requestStarted) {
          const contextReady = completeBranchContextTransition(getBranchGeneration());
          set({ loading: false, contextReady, contextError: null });
        } else {
          set({ loading: false, contextReady: false, contextError: normalizeApiError(error).message });
        }
      }
      throw error;
    } finally {
      changePendingBranchSwitches(sessionGeneration, -1);
      if (branchSwitchQueuesBySession.get(sessionGeneration) === queueTail) {
        branchSwitchQueuesBySession.delete(sessionGeneration);
      }
      resolveQueueTail();
      if (postSwitch.refresh && isCurrentBranchOperation(operation, sessionGeneration)) {
        void postSwitch.refresh().catch(() => undefined);
      }
    }
  },

  clear: () => {
    branchEpoch += 1;
    branchLoadEpoch += 1;
    beginBranchContextTransition();
    autoSingleBranchBootstrapped = false;
    set({ branches: [], activeBranch: null, viewMode: 'global', loading: false, contextReady: false, contextError: null });
  },
}));
