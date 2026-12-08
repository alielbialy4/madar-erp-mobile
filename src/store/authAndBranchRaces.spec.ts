import assert from 'node:assert/strict';
import Module from 'node:module';

(globalThis as { __DEV__?: boolean }).__DEV__ = false;
(globalThis as { ErrorUtils?: unknown }).ErrorUtils = { setGlobalHandler: () => {}, getGlobalHandler: () => () => {} };

const secureStore = new Map<string, string>();
const asyncStore = new Map<string, string>();
const mockI18n = { language: 'ar', isInitialized: true };
let failSecureDeletes = 0;
let failAsyncSetKey: string | null = null;
let failSecureSetAfterWrite = false;

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const originalLoad = (Module as unknown as { _load: (...args: unknown[]) => unknown })._load;
(Module as unknown as { _load: (...args: unknown[]) => unknown })._load = function (
  request: string,
  parent: unknown,
  isMain: boolean,
) {
  if (request === 'react-native') {
    return {
      Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios ?? o.default },
      I18nManager: { isRTL: true },
      Dimensions: { get: () => ({ width: 390, height: 844 }) },
      StyleSheet: { create: (s: unknown) => s, flatten: (s: unknown) => s },
      Appearance: { getColorScheme: () => 'light' },
      PixelRatio: { get: () => 2, roundToNearestPixel: (n: number) => n },
      NativeModules: {},
      AppRegistry: { registerComponent: () => {} },
    };
  }
  if (request === 'expo-modules-core') {
    return { NativeModulesProxy: {}, EventEmitter: class {}, requireNativeModule: () => ({}), requireOptionalNativeModule: () => null };
  }
  if (request === 'expo-file-system' || request === 'expo-file-system/legacy') {
    return { documentDirectory: '/tmp/', cacheDirectory: '/tmp/', getInfoAsync: async () => ({ exists: false }), makeDirectoryAsync: async () => {}, deleteAsync: async () => {} };
  }
  if (request === 'expo-print') return { printAsync: async () => {}, printToFileAsync: async () => ({ uri: '/tmp/a.pdf' }) };
  if (request === 'expo-sharing') return { isAvailableAsync: async () => false, shareAsync: async () => {} };
  if (request === 'expo-constants') return { default: { expoConfig: {} } };
  if (request === 'expo-updates') return { reloadAsync: async () => {} };
  if (request === 'react-native-tcp-socket') return { default: { createConnection: () => ({}) } };
  if (request === '@react-native-community/netinfo') {
    return { __esModule: true, default: { addEventListener: () => () => {}, fetch: async () => ({ isConnected: true }) } };
  }
  if (request === 'expo-secure-store') {
    return {
      getItemAsync: async (k: string) => secureStore.get(k) ?? null,
      setItemAsync: async (k: string, v: string) => {
        secureStore.set(k, v);
        if (failSecureSetAfterWrite) {
          failSecureSetAfterWrite = false;
          throw new Error('simulated SecureStore partial write failure');
        }
      },
      deleteItemAsync: async (k: string) => {
        if (failSecureDeletes > 0) {
          failSecureDeletes -= 1;
          throw new Error('simulated SecureStore delete failure');
        }
        secureStore.delete(k);
      },
    };
  }
  if (request === '@react-native-async-storage/async-storage') {
    return {
      __esModule: true,
      default: {
        getItem: async (k: string) => asyncStore.get(k) ?? null,
        setItem: async (k: string, v: string) => {
            if (failAsyncSetKey === k) {
              failAsyncSetKey = null;
              throw new Error('simulated AsyncStorage write failure');
            }
          asyncStore.set(k, v);
        },
        removeItem: async (k: string) => {
          asyncStore.delete(k);
        },
        getAllKeys: async () => Array.from(asyncStore.keys()),
        multiRemove: async (keys: string[]) => {
          for (const k of keys) asyncStore.delete(k);
        },
      },
    };
  }
  if (request === '@/i18n' || request.endsWith('/i18n') || request.endsWith('/i18n/index.ts')) {
    return { __esModule: true, default: mockI18n, i18n: mockI18n };
  }
  return originalLoad.call(this, request, parent, isMain);
};

async function run() {
  const { apiClient } = await import('@/api/client');
  const { useAuthStore } = await import('./authStore');
  const { useBranchStore } = await import('./branchStore');
  const { storageKeys } = await import('@/services/storage/keys');
  const {
    beginSessionTransition,
    activateSessionCredentials,
    isBranchContextReady,
    beginBranchContextTransition,
    advanceBranchGeneration,
    completeBranchContextTransition,
    captureBranchContextRequest,
    isBranchContextRequestCurrent,
    captureBranchMutationSnapshot,
    isBranchMutationSnapshotCurrent,
  } = await import('@/services/session/generation');
  let logoutAuthorization: string | null = null;

  // 4D: Overlapping login A vs login B -> B must win in Zustand & SecureStore
  const loginAStarted = deferred();
  const releaseLoginA = deferred();
  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url ?? '');
    if (url.includes('/auth/login')) {
      const body = JSON.parse(String(config.data ?? '{}')) as { email?: string };
      const isA = body.email === 'a@test.local';
      if (isA) {
        loginAStarted.resolve();
        await releaseLoginA.promise;
      }
      return {
        data: {
          status: 'success',
          data: {
            token: isA ? 'token-A' : 'token-B',
            user: { id: isA ? 1 : 2, name: isA ? 'User A' : 'User B', email: body.email, roles: ['owner'] },
          },
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    if (url.includes('/auth/branches')) {
      return {
        data: { status: 'success', data: { branches: [{ id: 'b1', name: 'Main' }] } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };

  const pA = useAuthStore.getState().login({ email: 'a@test.local', password: '123', tenant_slug: 't1' });
  await loginAStarted.promise;
  const pB = useAuthStore.getState().login({ email: 'b@test.local', password: '123', tenant_slug: 't1' });
  const resB = await pB;
  releaseLoginA.resolve();
  const resA = await pA;
  assert.equal(resA, false, 'Stale login A must abort');
  assert.equal(resB, true, `Newer login B must succeed (error: ${useAuthStore.getState().error})`);
  assert.equal(useAuthStore.getState().token, 'token-B');
  const storedSession = JSON.parse(secureStore.get(storageKeys.authSession) ?? '{}');
  assert.equal(storedSession.token, 'token-B', 'SecureStore must hold token-B, not token-A');

  // Branch switches serialize the server's current-branch mutation and the newest intent wins.
  useBranchStore.setState({
    branches: [{ id: 'b1', name: 'Branch 1' }, { id: 'b2', name: 'Branch 2' }] as never,
    activeBranch: { id: 'b1', name: 'Branch 1' } as never,
    viewMode: 'branch',
  });
  const currentBranchCalls: string[] = [];
  const branchAStarted = deferred();
  const releaseBranchA = deferred();
  apiClient.defaults.adapter = async (config) => {
    if (String(config.url ?? '').includes('/auth/branches')) {
      return {
        data: { status: 'success', data: { branches: [{ id: 'b1', name: 'Branch 1' }, { id: 'b2', name: 'Branch 2' }] } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    if (String(config.url ?? '').includes('/auth/current-branch')) {
      const headers = config.headers as unknown as { get?: (key: string) => string | undefined; 'X-Branch-Id'?: string };
      const target = headers.get?.('X-Branch-Id') ?? headers['X-Branch-Id'] ?? 'global';
      currentBranchCalls.push(target);
      if (target === 'b1') {
        branchAStarted.resolve();
        await releaseBranchA.promise;
      }
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const switchA = useBranchStore.getState().switchBranch('b1');
  await branchAStarted.promise;
  const switchB = useBranchStore.getState().switchBranch('b2');
  releaseBranchA.resolve();
  await Promise.allSettled([switchA, switchB]);
  assert.deepEqual(currentBranchCalls, ['b1', 'b2'], 'Switch requests must reach the Backend serially in intent order');
  assert.equal(useBranchStore.getState().activeBranch?.id, 'b2', 'The latest branch switch must own UI and persisted context');
  await assert.rejects(() => useBranchStore.getState().switchBranch('not-accessible'));

  // A branch list requested while a switch is in flight must not restore its old selection.
  useBranchStore.setState({ activeBranch: { id: 'b1', name: 'Branch 1' } as never, viewMode: 'branch' });
  const switchBStarted = deferred();
  const releaseSwitchB = deferred();
  let listCallsDuringSwitch = 0;
  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url ?? '');
    if (url.includes('/auth/branches')) {
      listCallsDuringSwitch += 1;
      return {
        data: { status: 'success', data: { branches: [{ id: 'b1', name: 'Branch 1' }, { id: 'b2', name: 'Branch 2' }] } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    if (url.includes('/auth/current-branch')) {
      switchBStarted.resolve();
      await releaseSwitchB.promise;
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const switchDuringList = useBranchStore.getState().switchBranch('b2');
  await switchBStarted.promise;
  const branchListDuringSwitch = useBranchStore.getState().loadBranches('b1');
  assert.equal(listCallsDuringSwitch, 0, 'A background branch refresh must defer while the server switch is pending');
  releaseSwitchB.resolve();
  await Promise.all([switchDuringList, branchListDuringSwitch]);
  assert.ok(listCallsDuringSwitch > 0, 'The deferred branch refresh must run after the switch completes');
  assert.equal(useBranchStore.getState().activeBranch?.id, 'b2', 'A refresh racing with a switch must not restore the pre-switch branch');

  // A same-session bootstrap triggered at switch commit must wait, then refresh the new branch.
  useBranchStore.setState({ activeBranch: { id: 'b1', name: 'Branch 1' } as never, viewMode: 'branch' });
  asyncStore.set(storageKeys.activeBranch, JSON.stringify({ id: 'b1', name: 'Branch 1' }));
  asyncStore.set(storageKeys.branchViewMode, JSON.stringify('branch'));
  useAuthStore.setState({ user: { id: 2, name: 'User B', roles: ['owner'] } } as never);
  let bootstrapBranchLists = 0;
  const bootstrapCompleted = deferred();
  let bootstrapTriggered = false;
  const unsubscribeBootstrap = useBranchStore.subscribe((state) => {
    if (!bootstrapTriggered && state.activeBranch?.id === 'b2' && !state.loading) {
      bootstrapTriggered = true;
      void useBranchStore.getState().bootstrap(useAuthStore.getState().user).then(() => bootstrapCompleted.resolve());
    }
  });
  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url ?? '');
    if (url.includes('/auth/branches')) {
      bootstrapBranchLists += 1;
      return { data: { status: 'success', data: { branches: [{ id: 'b1', name: 'Branch 1' }, { id: 'b2', name: 'Branch 2' }] } }, status: 200, statusText: 'OK', headers: {}, config };
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await useBranchStore.getState().switchBranch('b2');
  await bootstrapCompleted.promise;
  unsubscribeBootstrap();
  assert.ok(bootstrapBranchLists > 0, 'A bootstrap refresh racing with commit must load accessible branches after the switch');
  assert.equal(useBranchStore.getState().activeBranch?.id, 'b2', 'A same-session bootstrap must retain the committed branch');
  assert.equal(useBranchStore.getState().contextReady, true, 'A completed bootstrap must publish a ready branch context to subscribers');
  assert.equal(isBranchContextReady(), true, 'A same-session bootstrap must complete the committed branch context');

  // A normal logout clears storage and sends the original bearer for server-side revocation.
  apiClient.defaults.adapter = async (config) => {
    if (String(config.url ?? '').includes('/auth/logout')) {
      const headers = config.headers as unknown as { Authorization?: string; authorization?: string; get?: (key: string) => string | undefined };
      logoutAuthorization = headers.get?.('Authorization') ?? headers.Authorization ?? headers.authorization ?? null;
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await useAuthStore.getState().logout();
  assert.equal(useAuthStore.getState().token, null, 'Normal logout must clear in-memory authentication');
  assert.equal(secureStore.has(storageKeys.authSession), false, 'Normal logout must remove the persisted credential');
  assert.equal(logoutAuthorization, 'Bearer token-B', 'Normal logout must send the original bearer for revocation');

  apiClient.defaults.adapter = async (config) => {
    if (String(config.url ?? '').includes('/auth/login')) {
      return {
        data: { status: 'success', data: { token: 'token-B2', user: { id: 2, name: 'User B', roles: ['owner'] } } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    if (String(config.url ?? '').includes('/auth/branches')) {
      return { data: { status: 'success', data: { branches: [{ id: 'b1', name: 'Main' }] } }, status: 200, statusText: 'OK', headers: {}, config };
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  assert.equal(await useAuthStore.getState().login({ email: 'b2@test.local', password: '123', tenant_slug: 't1' }), true);

  // 4D: logout during refreshMe must not write stale credentials back
  const refreshStarted = deferred();
  const releaseRefresh = deferred();
  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url ?? '');
    if (url.includes('/auth/logout')) {
      const headers = config.headers as unknown as { Authorization?: string; authorization?: string; get?: (key: string) => string | undefined };
      logoutAuthorization = headers.get?.('Authorization') ?? headers.Authorization ?? headers.authorization ?? null;
      throw Object.assign(new Error('simulated network outage'), { isAxiosError: true, code: 'ERR_NETWORK', config });
    }
    if (url.includes('/auth/me')) {
      refreshStarted.resolve();
      await releaseRefresh.promise;
      return {
        data: { status: 'success', data: { user: { id: 2, name: 'User B', email: 'u@test.local' } } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const refreshP = useAuthStore.getState().refreshMe().catch((error: unknown) => error);
  await refreshStarted.promise;
  failSecureDeletes = 2;
  await assert.rejects(() => useAuthStore.getState().logout(), /simulated SecureStore delete failure/);
  releaseRefresh.resolve();
  await refreshP;
  assert.equal(useAuthStore.getState().token, null, 'Logout during refreshMe must stay logged out');
  assert.equal(secureStore.has(storageKeys.authSession), true, 'Failed SecureStore deletion is blocked by an invalidation tombstone');
  assert.equal(asyncStore.get(storageKeys.authSessionInvalidated), JSON.stringify(true));
  assert.equal(isBranchContextReady(), false, 'Logout must keep protected requests fenced during cleanup');
  assert.equal(logoutAuthorization, 'Bearer token-B2', 'Logout revocation must send the captured prior token despite network and storage failures');
  await useAuthStore.getState().bootstrap();
  assert.equal(useAuthStore.getState().token, null, 'Bootstrap must refuse a session with an invalidation tombstone');
  assert.equal(secureStore.has(storageKeys.authSession), false, 'Bootstrap removes a token invalidated by logout');

  // A partial login persistence failure must not leave a credential that bootstrap can restore.
  apiClient.defaults.adapter = async (config) => ({
    data: { status: 'success', data: { token: 'token-C', user: { id: 3, name: 'User C', roles: ['owner'] } } },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  });
  failAsyncSetKey = storageKeys.cachedUser;
  const loginC = await useAuthStore.getState().login({ email: 'c@test.local', password: '123', tenant_slug: 't1' });
  assert.equal(loginC, false, 'A failed cached-user write must abort session creation');
  assert.equal(secureStore.has(storageKeys.authSession), false, 'A partial login write must not persist an auth token');
  assert.equal(asyncStore.get(storageKeys.authSessionInvalidated), JSON.stringify(true), 'Failed login cleanup leaves a bootstrap tombstone');

  await useAuthStore.getState().bootstrap();
  apiClient.defaults.adapter = async (config) => ({
    data: { status: 'success', data: { token: 'token-D', user: { id: 4, name: 'User D', roles: ['owner'] } } },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  });
  failSecureSetAfterWrite = true;
  const loginD = await useAuthStore.getState().login({ email: 'd@test.local', password: '123', tenant_slug: 't1' });
  assert.equal(loginD, false, 'A SecureStore write that partially fails must abort login');
  assert.equal(secureStore.has(storageKeys.authSession), false, 'A partially written SecureStore token must be deleted');
  assert.equal(asyncStore.get(storageKeys.authSessionInvalidated), JSON.stringify(true), 'A partial SecureStore write leaves the invalidation tombstone');

  // 4E: Revoked branch in storage must be removed and replaced (or null if none accessible)
  asyncStore.set(storageKeys.activeBranch, JSON.stringify({ id: 'revoked-branch', name: 'Revoked' }));
  asyncStore.set(storageKeys.branchViewMode, JSON.stringify('branch'));
  useBranchStore.setState({ activeBranch: { id: 'revoked-branch', name: 'Revoked' } as never, viewMode: 'branch' });

  apiClient.defaults.adapter = async (config) => ({
    data: { status: 'success', data: { branches: [] } },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  });
  await useBranchStore.getState().loadBranches();
  assert.equal(useBranchStore.getState().activeBranch, null, 'No-accessible-branches must fail safely to null');
  assert.equal(useBranchStore.getState().contextReady, false, 'A branch-scoped user with no accessible branch must remain unready');
  assert.equal(useBranchStore.getState().contextError, null, 'An empty authorized branch list is distinguished from a fetch failure');
  assert.equal(asyncStore.has(storageKeys.activeBranch), false, 'Revoked branch must be removed from AsyncStorage');
  assert.equal(isBranchContextReady(), false, 'Branch mode with no authorized branches must remain fail-closed');

  apiClient.defaults.adapter = async () => {
    throw new Error('simulated branch list outage');
  };
  await useBranchStore.getState().loadBranches();
  assert.equal(useBranchStore.getState().contextReady, false, 'A branch list outage must remain fail-closed');
  assert.ok(useBranchStore.getState().contextError, 'A branch list outage must expose a retryable context error');

  const branchSessionGeneration = beginSessionTransition();
  secureStore.set(storageKeys.authSession, JSON.stringify({
    token: 'stale-branch-token',
    tenant_slug: 't1',
    user: { id: 3, current_branch_id: 'revoked-branch', roles: ['cashier'] },
  }));
  assert.equal(activateSessionCredentials(branchSessionGeneration), true);
  let protectedRequestSent = false;
  apiClient.defaults.adapter = async (config) => {
    protectedRequestSent = true;
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await assert.rejects(() => apiClient.get('/products'));
  assert.equal(protectedRequestSent, false, 'A stale user.current_branch_id must not bypass an empty authorized branch list');

  // A pending old-session switch must not suppress replacement-session branch bootstrap.
  const oldSessionGeneration = beginSessionTransition();
  assert.equal(activateSessionCredentials(oldSessionGeneration), true);
  useAuthStore.setState({ token: 'old-session-token', user: { id: 5, name: 'Old', roles: ['cashier'] }, tenantSlug: 'old-tenant' } as never);
  useBranchStore.setState({
    branches: [{ id: 'b1', name: 'Branch 1' }, { id: 'b2', name: 'Branch 2' }] as never,
    activeBranch: { id: 'b1', name: 'Branch 1' } as never,
    viewMode: 'branch',
  });
  const oldSwitchStarted = deferred();
  const releaseOldSwitch = deferred();
  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url ?? '');
    if (url.includes('/auth/current-branch')) {
      oldSwitchStarted.resolve();
      await releaseOldSwitch.promise;
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const oldSwitch = useBranchStore.getState().switchBranch('b2').catch((error: unknown) => error);
  await oldSwitchStarted.promise;
  await useAuthStore.getState().logout();

  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url ?? '');
    if (url.includes('/auth/login')) {
      return { data: { status: 'success', data: { token: 'new-session-token', user: { id: 6, name: 'New', roles: ['cashier'] } } }, status: 200, statusText: 'OK', headers: {}, config };
    }
    if (url.includes('/auth/branches')) {
      return { data: { status: 'success', data: { branches: [{ id: 'b1', name: 'Branch 1' }, { id: 'b2', name: 'Branch 2' }] } }, status: 200, statusText: 'OK', headers: {}, config };
    }
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  assert.equal(await useAuthStore.getState().login({ email: 'new@test.local', password: '123', tenant_slug: 'new-tenant' }), true);
  assert.equal(useBranchStore.getState().activeBranch?.id, 'b1', 'A replacement session must load its own authorized branch while an old switch is pending');
  assert.equal(isBranchContextReady(), true, 'An old-session branch switch must not leave the replacement context unready');
  releaseOldSwitch.resolve();
  await oldSwitch;
  assert.equal(useBranchStore.getState().activeBranch?.id, 'b1', 'A stale old-session switch response must not replace the new session branch');
  assert.equal(isBranchContextReady(), true, 'Completing a stale switch must not invalidate the replacement branch context');

  // A context snapshot must reject A→B→A responses even when the final identifier matches.
  let snapshotGeneration = beginBranchContextTransition();
  assert.equal(completeBranchContextTransition(snapshotGeneration), true);
  const originalBranchARequest = captureBranchContextRequest('b1');
  beginBranchContextTransition();
  snapshotGeneration = advanceBranchGeneration();
  assert.equal(completeBranchContextTransition(snapshotGeneration), true);
  beginBranchContextTransition();
  snapshotGeneration = advanceBranchGeneration();
  assert.equal(completeBranchContextTransition(snapshotGeneration), true);
  assert.equal(isBranchContextRequestCurrent(originalBranchARequest, 'b1'), false, 'A→B→A must reject the original request by generation');
  assert.equal(isBranchContextRequestCurrent(originalBranchARequest, 'b2'), false, 'An A request must not be accepted for branch B');
  const closeBranchA = captureBranchMutationSnapshot('b1', 'b1', 'shift-17');
  assert.equal(isBranchMutationSnapshotCurrent(closeBranchA, 'b1', 'b1', 'shift-17'), true, 'A mutation may proceed in its captured branch and record');
  assert.equal(isBranchMutationSnapshotCurrent(closeBranchA, 'b1', 'b2', 'shift-17'), false, 'An open form must not retarget its mutation to another branch');
  assert.equal(isBranchMutationSnapshotCurrent(closeBranchA, 'b1', 'b1', 'shift-18'), false, 'A close form must not retarget to a different shift');

  console.log('authAndBranchRaces.spec.ts: OK');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
