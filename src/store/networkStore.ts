import NetInfo, { NetInfoSubscription } from '@react-native-community/netinfo';
import { create } from 'zustand';

type NetworkState = {
  isOnline: boolean;
  isDeviceConnected: boolean;
  isBackendReachable: boolean;
  isInternetReachable: boolean | null;
  lastOnlineAt: string | null;
  start: () => () => void;
  reportBackendReachable: () => void;
  reportBackendUnreachable: () => void;
  probeBackendReachability: () => Promise<boolean>;
};

let unsubscribe: NetInfoSubscription | null = null;
let probeTimer: ReturnType<typeof setInterval> | null = null;
let startRefCount = 0;
let syncCallback: (() => Promise<void>) | null = null;
let backendProbeFn: (() => Promise<boolean>) | null = null;

export function registerAutoSyncCallback(cb: () => Promise<void>) {
  syncCallback = cb;
}

export function registerBackendReachabilityProbe(fn: (() => Promise<boolean>) | null) {
  backendProbeFn = fn;
}

function stopReachabilityProbe() {
  if (probeTimer) {
    clearInterval(probeTimer);
    probeTimer = null;
  }
}

export const useNetworkStore = create<NetworkState>((set, get) => {
  const applyFlags = (next: {
    isDeviceConnected?: boolean;
    isBackendReachable?: boolean;
    isInternetReachable?: boolean | null;
  }) => {
    const prev = get();
    const isDeviceConnected = next.isDeviceConnected ?? prev.isDeviceConnected;
    const isBackendReachable = next.isBackendReachable ?? prev.isBackendReachable;
    const isInternetReachable =
      next.isInternetReachable !== undefined ? next.isInternetReachable : prev.isInternetReachable;
    const wasOnline = prev.isOnline;
    const nowOnline = Boolean(isDeviceConnected && isBackendReachable);

    set({
      isDeviceConnected,
      isBackendReachable,
      isInternetReachable,
      isOnline: nowOnline,
      ...(nowOnline ? { lastOnlineAt: new Date().toISOString() } : {}),
    });

    if (nowOnline) {
      stopReachabilityProbe();
    } else if (isDeviceConnected && !isBackendReachable && backendProbeFn && startRefCount > 0) {
      if (!probeTimer) {
        probeTimer = setInterval(() => {
          void get().probeBackendReachability();
        }, 6000);
      }
    } else if (!isDeviceConnected) {
      stopReachabilityProbe();
    }

    if (!wasOnline && nowOnline && syncCallback) {
      void syncCallback();
    }
  };

  return {
    isOnline: true,
    isDeviceConnected: true,
    isBackendReachable: true,
    isInternetReachable: null,
    lastOnlineAt: null,
    reportBackendReachable: () => {
      const state = get();
      if (state.isBackendReachable && state.isOnline && state.lastOnlineAt) {
        const elapsed = Date.now() - Date.parse(state.lastOnlineAt);
        if (Number.isFinite(elapsed) && elapsed < 15_000) return;
      }
      applyFlags({ isBackendReachable: true });
    },
    reportBackendUnreachable: () => {
      applyFlags({ isBackendReachable: false });
    },
    probeBackendReachability: async () => {
      if (!backendProbeFn || !get().isDeviceConnected) return false;
      try {
        const ok = await backendProbeFn();
        applyFlags({ isBackendReachable: ok });
        return ok;
      } catch {
        applyFlags({ isBackendReachable: false });
        return false;
      }
    },
    start: () => {
      startRefCount += 1;
      let disposed = false;
      if (!unsubscribe) {
        unsubscribe = NetInfo.addEventListener((state) => {
          const reachable = state.isInternetReachable;
          const deviceConnected = Boolean(state.isConnected && reachable !== false);
          const prevDeviceConnected = get().isDeviceConnected;
          applyFlags({
            isDeviceConnected: deviceConnected,
            isInternetReachable: reachable,
            ...(deviceConnected && !prevDeviceConnected ? { isBackendReachable: true } : {}),
          });
          if (deviceConnected && !get().isBackendReachable) {
            void get().probeBackendReachability();
          }
        });
        void NetInfo.fetch().then((state) => {
          const reachable = state.isInternetReachable;
          const deviceConnected = Boolean(state.isConnected && reachable !== false);
          applyFlags({
            isDeviceConnected: deviceConnected,
            isInternetReachable: reachable,
          });
        });
      }
      return () => {
        if (disposed) return;
        disposed = true;
        startRefCount = Math.max(0, startRefCount - 1);
        if (startRefCount === 0) {
          stopReachabilityProbe();
          if (unsubscribe) {
            unsubscribe();
            unsubscribe = null;
          }
        }
      };
    },
  };
});
