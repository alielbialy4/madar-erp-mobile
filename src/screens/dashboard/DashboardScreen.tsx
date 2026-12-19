import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { AppScreen } from '@/components/layout';
import { DashboardShortcutsHub } from '@/components/dashboard/DashboardShortcutsHub';
import { BranchDashboardView, type BranchOperationalPayload } from '@/components/dashboard/BranchDashboardView';
import { GlobalDashboardView, type GlobalAnalyticsPayload } from '@/components/dashboard/GlobalDashboardView';
import { CashierDashboardView } from '@/components/dashboard/CashierDashboardView';
import { dashboardAPI } from '@/api/dashboard';
import { useBranchStore } from '@/store/branchStore';
import { APP_IS_RTL } from '@/bootstrap/rtl';
import { useAuthStore } from '@/store/authStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import {
  subscribeDomainInvalidation,
  type InvalidatedDomain,
} from '@/services/cache/domainInvalidation';
import { canAccessBranchOperationalDashboard, hasPermission } from '@/utils/permissions';

const DASHBOARD_INVALIDATE_DOMAINS: InvalidatedDomain[] = [
  'sales',
  'vaults',
  'expenses',
  'purchases',
  'customers',
  'suppliers',
  'shifts',
  'inventory',
  'products',
  'branches',
  'dining',
  'delivery',
  'budgets',
  'employees',
  'marketing',
];
import { spacing } from '@/constants/spacing';
import { useTu } from '@/i18n/useTu';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';

type Props = {
  navigation: BottomTabNavigationProp<MainTabParamList>;
};

export function DashboardScreen({ navigation }: Props) {
  const tx = useTu();
  const isFocused = useIsFocused();
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branchLoading = useBranchStore((s) => s.loading);
  const isGlobalView = viewMode === 'global';
  const canAccessBranch = canAccessBranchOperationalDashboard(user);
  const canViewGlobalAnalytics = Boolean(
    user?.is_super_admin || hasPermission(user, ['view_dashboard', 'view_reports', 'access_admin_routes']),
  );

  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [globalData, setGlobalData] = useState<GlobalAnalyticsPayload | null>(null);
  const [branchData, setBranchData] = useState<BranchOperationalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastUpdatedLabel = useMemo(
    () =>
      lastUpdatedAt
        ? lastUpdatedAt.toLocaleTimeString(APP_IS_RTL ? 'ar-EG-u-nu-latn' : 'en-US', { hour: '2-digit', minute: '2-digit' })
        : '—',
    [lastUpdatedAt],
  );

  const requestSeqRef = useRef(0);

  const refreshNow = useCallback(
    async (opts?: { silent?: boolean }) => {
      const seq = ++requestSeqRef.current;
      const silent = opts?.silent === true;
      if (!silent) setLoading(true);
      setError(null);
      try {
        if (isGlobalView && canViewGlobalAnalytics) {
          const res = await dashboardAPI.getGlobalAnalytics();
          if (seq !== requestSeqRef.current) return;
          setGlobalData((extractData<GlobalAnalyticsPayload>(res) ?? {}) as GlobalAnalyticsPayload);
          setBranchData(null);
        } else if (canAccessBranch && activeBranch?.id) {
          const res = await dashboardAPI.getBranchOperational();
          if (seq !== requestSeqRef.current) return;
          setBranchData((extractData<BranchOperationalPayload>(res) ?? {}) as BranchOperationalPayload);
          setGlobalData(null);
        } else {
          if (seq !== requestSeqRef.current) return;
          setGlobalData(null);
          setBranchData(null);
        }
        if (seq === requestSeqRef.current) {
          setLastUpdatedAt(new Date());
        }
      } catch (err) {
        if (seq === requestSeqRef.current) {
          setError(normalizeApiError(err).message);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isGlobalView, canViewGlobalAnalytics, canAccessBranch, activeBranch?.id],
  );

  const lastScopeKeyRef = useRef<string | null>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const dirtyRef = useRef<boolean>(false);
  const rolesKey = Array.isArray(user?.roles) ? user.roles.join(',') : '';
  const permissionsKey = Array.isArray(user?.permissions) ? user.permissions.join(',') : '';
  const scopeKey = `${user?.id ?? 'anon'}:${rolesKey}:${permissionsKey}:${isGlobalView ? 'global' : (activeBranch?.id ?? 'none')}:${canAccessBranch ? '1' : '0'}:${canViewGlobalAnalytics ? '1' : '0'}`;

  useEffect(() => {
    if (!isFocused) return;
    const scopeChanged = lastScopeKeyRef.current !== scopeKey;
    const stale = Date.now() - lastFetchedAtRef.current >= 10_000;
    if (scopeChanged || dirtyRef.current || stale) {
      lastScopeKeyRef.current = scopeKey;
      dirtyRef.current = false;
      lastFetchedAtRef.current = Date.now();
      void refreshNow({ silent: !scopeChanged && (globalData !== null || branchData !== null) });
    }
  }, [refreshNow, isFocused, scopeKey, globalData, branchData]);

  useEffect(() => {
    if (!isFocused) return;
    const id = setInterval(() => {
      if (AppState.currentState && AppState.currentState !== 'active') return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      if (!require('@/store/networkStore').useNetworkStore.getState().isOnline) return;
      lastFetchedAtRef.current = Date.now();
      void refreshNow({ silent: true });
    }, 30000);
    return () => clearInterval(id);
  }, [refreshNow, isFocused]);

  useEffect(() => {
    return subscribeDomainInvalidation(DASHBOARD_INVALIDATE_DOMAINS, () => {
      dirtyRef.current = true;
      if (isFocused) {
        dirtyRef.current = false;
        lastFetchedAtRef.current = Date.now();
        void refreshNow({ silent: true });
      }
    });
  }, [refreshNow, isFocused]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void refreshNow({ silent: true });
  }, [refreshNow]);

  const shell = useMemo(
    () => ({
      lastUpdatedLabel,
      isLoading: loading || refreshing,
      onRefresh: () => void refreshNow({ silent: true }),
    }),
    [lastUpdatedLabel, loading, refreshing, refreshNow],
  );

  const pageTitle = tx('لوحة التحكم');

  const pageSubtitle = isGlobalView
    ? tx('مركز العمليات — إيرادات، مبيعات، ومقارنة الفروع.')
    : canAccessBranch
      ? tx('تشغيل الفرع — مؤشرات اليوم، الوردية، والتنبيهات.')
      : tx('ورديتك ومبيعاتك في هذا الفرع.');

  return (
    <AppScreen
      title={pageTitle}
      subtitle={pageSubtitle}
      noHeader
      scroll
      refreshing={refreshing}
      onRefresh={onRefresh}
      contentStyle={{ padding: 0, gap: spacing.md }}
    >
      {isGlobalView ? (
        <GlobalDashboardView
          data={globalData}
          loading={loading}
          error={error}
          shell={shell}
          onRetry={() => void refreshNow()}
        />
      ) : !canAccessBranch ? (
        <CashierDashboardView shell={shell} navigation={navigation} />
      ) : (
        <BranchDashboardView
          data={branchData}
          loading={loading || branchLoading || (!branchData && !error)}
          error={error}
          shell={shell}
          navigation={navigation}
          onRetry={() => void refreshNow()}
        />
      )}
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl }}>
        <DashboardShortcutsHub navigation={navigation} />
      </View>
    </AppScreen>
  );
}
