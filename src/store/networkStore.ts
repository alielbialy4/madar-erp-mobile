import NetInfo, { NetInfoSubscription } from '@react-native-community/netinfo';
import { Platform } from 'react-native';
import { create } from 'zustand';

type NetworkState = {
  isOnline: boolean;
  isInternetReachable: boolean | null;
  lastOnlineAt: string | null;
  start: () => () => void;
};

let unsubscribe: NetInfoSubscription | null = null;
let webCleanup: (() => void) | null = null;
let syncCallback: (() => Promise<void>) | null = null;
let subscriberCount = 0;

function isWebNavigatorOnline(): boolean {
  if (Platform.OS !== 'web') return true;
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') return true;
  return navigator.onLine;
}

export function registerAutoSyncCallback(cb: () => Promise<void>) {
  syncCallback = cb;
}

export const useNetworkStore = create<NetworkState>((set, get) => {
  const applyConnectivity = (nowOnline: boolean, reachable: boolean | null, triggerAutoSync: boolean) => {
    const wasOnline = get().isOnline;
    set({
      isInternetReachable: reachable,
      isOnline: nowOnline,
      ...(nowOnline ? { lastOnlineAt: new Date().toISOString() } : {}),
    });
    if (triggerAutoSync && !wasOnline && nowOnline && syncCallback) {
      void syncCallback();
    }
  };

  return {
    isOnline: isWebNavigatorOnline(),
    isInternetReachable: null,
    lastOnlineAt: null,
    start: () => {
      subscriberCount += 1;
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        subscriberCount = Math.max(0, subscriberCount - 1);
        if (subscriberCount === 0) {
          unsubscribe?.();
          unsubscribe = null;
          webCleanup?.();
          webCleanup = null;
        }
      };

      if (unsubscribe || webCleanup) return release;

      unsubscribe = NetInfo.addEventListener((state) => {
        const browserOnline = isWebNavigatorOnline();
        const reachable = !browserOnline ? false : state.isInternetReachable;
        const nowOnline = browserOnline && Boolean(state.isConnected && reachable !== false);
        applyConnectivity(nowOnline, reachable, true);
      });

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const onBrowserOnline = () => {
          applyConnectivity(true, true, true);
        };
        const onBrowserOffline = () => {
          applyConnectivity(false, false, false);
        };
        window.addEventListener('online', onBrowserOnline, false);
        window.addEventListener('offline', onBrowserOffline, false);
        webCleanup = () => {
          window.removeEventListener('online', onBrowserOnline, false);
          window.removeEventListener('offline', onBrowserOffline, false);
        };
      }

      void NetInfo.fetch().then((state) => {
        const browserOnline = isWebNavigatorOnline();
        const reachable = !browserOnline ? false : state.isInternetReachable;
        const nowOnline = browserOnline && Boolean(state.isConnected && reachable !== false);
        applyConnectivity(nowOnline, reachable, false);
      });

      return release;
    },
  };
});
