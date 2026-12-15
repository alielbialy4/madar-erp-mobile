import assert from 'node:assert/strict';
import Module from 'node:module';
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios';

(globalThis as { __DEV__?: boolean }).__DEV__ = false;
(globalThis as { ErrorUtils?: unknown }).ErrorUtils = {
  getGlobalHandler: () => () => {},
  setGlobalHandler: () => {},
};
const memoryStore = new Map<string, string>();

const origLoad = (Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown })._load;
(Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown })._load = function (
  req: string,
  parent: unknown,
  isMain: boolean,
) {
  if (req === 'react-native') {
    return {
      Platform: { OS: 'web', select: (o: Record<string, unknown>) => o.web ?? o.default },
      StyleSheet: { create: (s: unknown) => s, hairlineWidth: 1 },
      NativeModules: {},
      AppRegistry: { registerComponent: () => {} },
      View: 'View',
      Text: 'Text',
      Pressable: 'Pressable',
    };
  }
  if (req === 'expo-secure-store') {
    return {
      getItemAsync: async (k: string) => memoryStore.get(`sec:${k}`) ?? null,
      setItemAsync: async (k: string, v: string) => void memoryStore.set(`sec:${k}`, v),
      deleteItemAsync: async (k: string) => void memoryStore.delete(`sec:${k}`),
    };
  }
  if (req === '@react-native-async-storage/async-storage') {
    return {
      __esModule: true,
      default: {
        getItem: async (k: string) => memoryStore.get(k) ?? null,
        setItem: async (k: string, v: string) => void memoryStore.set(k, v),
        removeItem: async (k: string) => void memoryStore.delete(k),
        getAllKeys: async () => [...memoryStore.keys()],
        multiRemove: async (keys: string[]) => keys.forEach((k) => memoryStore.delete(k)),
      },
    };
  }
  if (req === '@react-native-community/netinfo') {
    return {
      __esModule: true,
      default: {
        addEventListener: () => () => {},
        fetch: async () => ({ isConnected: true, isInternetReachable: true }),
      },
    };
  }
  if (req === 'expo-constants') {
    return { __esModule: true, default: { expoConfig: { extra: {} } } };
  }
  if (req === 'expo-modules-core') {
    return { requireOptionalNativeModule: () => null, requireNativeModule: () => ({}), EventEmitter: class {} };
  }
  if (req === 'expo-file-system' || req === 'expo-file-system/legacy' || req === 'expo-haptics') {
    return {};
  }
  return origLoad.call(this, req, parent, isMain);
};

async function main() {
  const { apiClient, bumpSessionGeneration, setUnauthorizedHandler } = await import('@/api/client');
  const { branchesAPI } = await import('@/api/branches');
  const { getBranchGeneration, useBranchStore } = await import('@/store/branchStore');
  const { AppErrorBoundary } = await import('@/components/feedback/AppErrorBoundary');

  // 1. Behavioral sessionGeneration test on apiClient
  let unauthorizedCalls = 0;
  setUnauthorizedHandler(async () => {
    unauthorizedCalls += 1;
  });

  const originalAdapter = apiClient.defaults.adapter;
  try {
    let releaseDelayed401!: () => void;
    const delayedGate = new Promise<void>((resolve) => {
      releaseDelayed401 = resolve;
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const url = String(config.url ?? '');
      if (url.includes('/delayed-old-401')) {
        await delayedGate;
        const err = new Error('Unauthorized') as Error & {
          config: InternalAxiosRequestConfig;
          response: AxiosResponse;
          isAxiosError: boolean;
        };
        err.config = config;
        err.isAxiosError = true;
        err.response = {
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
          data: { message: 'Unauthenticated' },
        };
        throw err;
      }
      if (url.includes('/current-401')) {
        const err = new Error('Unauthorized') as Error & {
          config: InternalAxiosRequestConfig;
          response: AxiosResponse;
          isAxiosError: boolean;
        };
        err.config = config;
        err.isAxiosError = true;
        err.response = {
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
          data: { message: 'Unauthenticated' },
        };
        throw err;
      }
      if (url.includes('/forbidden-403')) {
        const err = new Error('Forbidden') as Error & {
          config: InternalAxiosRequestConfig;
          response: AxiosResponse;
          isAxiosError: boolean;
        };
        err.config = config;
        err.isAxiosError = true;
        err.response = {
          status: 403,
          statusText: 'Forbidden',
          headers: {},
          config,
          data: { message: 'Forbidden' },
        };
        throw err;
      }
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { status: 'success', data: {} },
      };
    };

    // Start request in Session A
    const oldReq = apiClient.get('/delayed-old-401').catch((e) => e);
    await new Promise((r) => setTimeout(r, 10));

    // Switch to Session B before Session A's 401 arrives
    bumpSessionGeneration();
    releaseDelayed401();
    await oldReq;
    assert.equal(unauthorizedCalls, 0, 'Stale 401 from previous sessionGeneration must NOT trigger logout');

    // Ordinary 403 in current session must NOT trigger logout
    await apiClient.get('/forbidden-403').catch((e) => e);
    assert.equal(unauthorizedCalls, 0, '403 Forbidden must NOT trigger logout');

    // Genuine 401 in current session MUST trigger logout once
    await apiClient.get('/current-401').catch((e) => e);
    assert.equal(unauthorizedCalls, 1, 'Current-session 401 must trigger logout');
  } finally {
    apiClient.defaults.adapter = originalAdapter;
  }

  // 2. Behavioral branchStore revoked-branch & concurrent branchGeneration test
  const origList = branchesAPI.listAccessible;
  const origSwitch = branchesAPI.switchCurrent;
  try {
    useBranchStore.setState({
      branches: [{ id: 'br-revoked', name: 'Revoked' } as never],
      activeBranch: { id: 'br-revoked', name: 'Revoked' } as never,
      viewMode: 'branch',
      loading: false,
    });

    branchesAPI.listAccessible = async () =>
      ({
        status: 'success',
        data: { branches: [{ id: 'br-2', name: 'Branch 2' }] },
      }) as never;
    await useBranchStore.getState().loadBranches();
    assert.equal(
      useBranchStore.getState().activeBranch?.id,
      'br-2',
      'Revoked activeBranch must fall back to remaining authorized branch',
    );

    branchesAPI.listAccessible = async () =>
      ({ status: 'success', data: { branches: [] } }) as never;
    await useBranchStore.getState().loadBranches();
    assert.equal(
      useBranchStore.getState().activeBranch,
      null,
      'When no authorized branches remain, activeBranch must clear to null',
    );

    // Concurrent loadBranches vs switchBranch race
    let releaseStaleList!: () => void;
    const staleListGate = new Promise<void>((r) => {
      releaseStaleList = r;
    });
    useBranchStore.setState({
      branches: [
        { id: 'br-1', name: 'Branch 1' } as never,
        { id: 'br-2', name: 'Branch 2' } as never,
      ],
      activeBranch: { id: 'br-1', name: 'Branch 1' } as never,
      viewMode: 'branch',
      loading: false,
    });
    branchesAPI.listAccessible = async () => {
      await staleListGate;
      return {
        status: 'success',
        data: { branches: [{ id: 'br-1', name: 'Branch 1' }] },
      } as never;
    };
    branchesAPI.switchCurrent = async () => ({ status: 'success', data: {} }) as never;

    const genBefore = getBranchGeneration();
    const staleLoad = useBranchStore.getState().loadBranches();
    await new Promise((r) => setTimeout(r, 10));
    await useBranchStore.getState().switchBranch('br-2');
    assert.ok(getBranchGeneration() > genBefore);
    assert.equal(useBranchStore.getState().activeBranch?.id, 'br-2');

    releaseStaleList();
    await staleLoad;
    assert.equal(
      useBranchStore.getState().activeBranch?.id,
      'br-2',
      'Stale loadBranches response must NOT overwrite newer switchBranch state',
    );
  } finally {
    branchesAPI.listAccessible = origList;
    branchesAPI.switchCurrent = origSwitch;
    useBranchStore.getState().clear();
  }

  // 3. Behavioral AppErrorBoundary state transition test
  const errState = AppErrorBoundary.getDerivedStateFromError(new Error('Simulated render crash'));
  assert.equal(errState.hasError, true);
  assert.equal(errState.errorMessage, 'Simulated render crash');

  console.log('sessionAndBranchIsolation.spec.ts: OK');
}

void main();
