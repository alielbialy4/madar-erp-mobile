import React, { useEffect } from 'react';
import { View } from 'react-native';
import { screenRtl } from '@/constants/layout';
import { AppLoadingState } from '@/components/feedback';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { registerAutoSyncCallback } from '@/store/networkStore';
import { syncAll, startSyncInterval } from '@/services/sync/syncService';
import { usePrintStore } from '@/store/printStore';
import { useColors } from '@/hooks/useColors';
import { useTu } from '@/i18n/useTu';
import { AuthNavigator } from './AuthNavigator';
import { MainTabs } from './MainTabs';

registerAutoSyncCallback(async () => {
  const token = useAuthStore.getState().token;
  if (!token) return;
  if (!useBranchStore.getState().contextReady) {
    try {
      await useBranchStore
        .getState()
        .loadBranches(useBranchStore.getState().activeBranch?.id ?? null);
    } catch {
      /* branch verification retry is best-effort; syncAll checks activeBranch & apiClient fence */
    }
  }
  const branch = useBranchStore.getState().activeBranch;
  if (!branch?.id || !useBranchStore.getState().contextReady) return;
  try {
    await syncAll();
  } catch (err) {
    if (__DEV__) {
      console.warn('[sync] auto-sync on reconnect failed', err);
    }
  }
});

export function RootNavigator() {
  const c = useColors();
  const tx = useTu();
  const bootstrapping = useAuthStore((state) => state.bootstrapping);
  const token = useAuthStore((state) => state.token);

  useEffect(() => {
    const stopSyncInterval = startSyncInterval(60_000);
    void usePrintStore.getState().refresh();
    return () => {
      stopSyncInterval();
    };
  }, []);

  if (bootstrapping) {
    return (
      <View style={[{ flex: 1, justifyContent: 'center', backgroundColor: c.background }, screenRtl]}>
        <AppLoadingState message={tx('جاري التحقق من الجلسة...')} />
      </View>
    );
  }

  return token ? <MainTabs /> : <AuthNavigator />;
}
