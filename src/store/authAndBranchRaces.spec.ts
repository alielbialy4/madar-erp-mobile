import assert from 'node:assert/strict';
import Module from 'node:module';

(globalThis as { __DEV__?: boolean }).__DEV__ = false;
(globalThis as { ErrorUtils?: unknown }).ErrorUtils = { setGlobalHandler: () => {}, getGlobalHandler: () => () => {} };

const secureStore = new Map<string, string>();
const asyncStore = new Map<string, string>();
const mockI18n = { language: 'ar', isInitialized: true };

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
        await new Promise((r) => setTimeout(r, 15));
        secureStore.set(k, v);
      },
      deleteItemAsync: async (k: string) => {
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

  // 4D: Overlapping login A vs login B -> B must win in Zustand & SecureStore
  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url ?? '');
    if (url.includes('/auth/login')) {
      const body = JSON.parse(String(config.data ?? '{}')) as { email?: string };
      const isA = body.email === 'a@test.local';
      await new Promise((r) => setTimeout(r, isA ? 40 : 5));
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
    if (url.includes('/branches/accessible')) {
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
  await new Promise((r) => setTimeout(r, 10));
  const pB = useAuthStore.getState().login({ email: 'b@test.local', password: '123', tenant_slug: 't1' });
  const [resA, resB] = await Promise.all([pA, pB]);
  assert.equal(resA, false, 'Stale login A must abort');
  assert.equal(resB, true, `Newer login B must succeed (error: ${useAuthStore.getState().error})`);
  assert.equal(useAuthStore.getState().token, 'token-B');
  const storedSession = JSON.parse(secureStore.get(storageKeys.authSession) ?? '{}');
  assert.equal(storedSession.token, 'token-B', 'SecureStore must hold token-B, not token-A');

  // 4D: logout during refreshMe must not write stale credentials back
  apiClient.defaults.adapter = async (config) => {
    const url = String(config.url ?? '');
    if (url.includes('/auth/me')) {
      await new Promise((r) => setTimeout(r, 40));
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
  const refreshP = useAuthStore.getState().refreshMe();
  await new Promise((r) => setTimeout(r, 10));
  await useAuthStore.getState().logout();
  await refreshP;
  assert.equal(useAuthStore.getState().token, null, 'Logout during refreshMe must stay logged out');
  assert.equal(secureStore.has(storageKeys.authSession), false, 'SecureStore must remain cleared after delayed refreshMe');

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
  assert.equal(asyncStore.has(storageKeys.activeBranch), false, 'Revoked branch must be removed from AsyncStorage');

  console.log('authAndBranchRaces.spec.ts: OK');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
