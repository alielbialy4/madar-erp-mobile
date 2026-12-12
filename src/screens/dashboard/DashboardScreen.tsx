import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { AppScreen } from '@/components/layout';
import { DashboardHero } from '@/components/dashboard/DashboardHero';
import { DashboardScopePill } from '@/components/dashboard/DashboardScopePill';
import { DashboardShortcutsHub } from '@/components/dashboard/DashboardShortcutsHub';
import { BranchDashboardView, type BranchOperationalPayload } from '@/components/dashboard/BranchDashboardView';
import { GlobalDashboardView, type GlobalAnalyticsPayload } from '@/components/dashboard/GlobalDashboardView';
import { CashierDashboardView } from '@/components/dashboard/CashierDashboardView';
import { WaiterDashboardView } from '@/components/dashboard/WaiterDashboardView';
import { KitchenDashboardView } from '@/components/dashboard/KitchenDashboardView';
import { dashboardAPI, type DashboardHomeData } from '@/api/dashboard';
import { useBranchStore } from '@/store/branchStore';
import { useAuthStore } from '@/store/authStore';
import { useLocaleStore } from '@/store/localeStore';
import { useColors } from '@/hooks/useColors';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { canAccessBranchOperationalDashboard, getDashboardBranchMode, hasRole } from '@/utils/permissions';
import { spacing } from '@/constants/spacing';
import { useTu } from '@/i18n/useTu';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';
import { dateDaysAgoLocal, todayLocalDateString } from '@/utils/dateLocal';
import { captureBranchContextRequest, canAttachSessionCredentials, isBranchContextRequestCurrent } from '@/services/session/generation';

type Props = {
  navigation: BottomTabNavigationProp<MainTabParamList>;
};

export function DashboardScreen({ navigation }: Props) {
  const tx = useTu();
  const c = useColors();
  const isFocused = useIsFocused();
  const user = useAuthStore((s) => s.user);
  const language = useLocaleStore((s) => s.language);
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branchContextReady = useBranchStore((s) => s.contextReady);
  const isGlobalView = viewMode === 'global';
  const canAccessBranch = canAccessBranchOperationalDashboard(user);
  const isCashier = hasRole(user, ['cashier']);
  const isWaiterRole = hasRole(user, ['waiter']) && !canAccessBranch && !isCashier;
  const isKitchenRole =
    hasRole(user, ['kitchen', 'kitchen_user']) && !canAccessBranch && !isCashier && !isWaiterRole;
  const branchMode = getDashboardBranchMode(canAccessBranch, isCashier);

  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [globalData, setGlobalData] = useState<GlobalAnalyticsPayload | null>(null);
  const [branchData, setBranchData] = useState<BranchOperationalPayload | null>(null);
  const [homeData, setHomeData] = useState<DashboardHomeData | null>(null);
  const [allTime, setAllTime] = useState(false);
  const [dateRange, setDateRange] = useState(() => ({ from: dateDaysAgoLocal(29), to: todayLocalDateString() }));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestEpoch = useRef(0);
  const scopeKeyRef = useRef<string | null>(null);
  const reportRangeKeyRef = useRef<string | null>(null);

  const lastUpdatedLabel = useMemo(() => {
    if (!lastUpdatedAt) return '—';
    const timeLocale =
      language === 'fr' ? 'fr-FR' : language === 'en' ? 'en-US' : 'ar-EG-u-nu-latn';
    return lastUpdatedAt.toLocaleTimeString(timeLocale, { hour: '2-digit', minute: '2-digit' });
  }, [language, lastUpdatedAt]);

  const refreshNow = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = opts?.silent === true;
      if (canAttachSessionCredentials() && !useBranchStore.getState().contextReady) {
        if (!silent) setLoading(true);
        setError(null);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);
      const requestId = ++requestEpoch.current;
      const requestBranchId = isGlobalView ? null : activeBranch?.id ?? null;
      const scopeKey = `${isGlobalView ? 'global' : 'branch'}:${requestBranchId ?? 'none'}`;
      if (scopeKeyRef.current !== scopeKey) {
        scopeKeyRef.current = scopeKey;
        setGlobalData(null);
        setBranchData(null);
        setHomeData(null);
      }
      const reportRangeKey = allTime ? 'all-time' : `${dateRange.from}:${dateRange.to}`;
      if (reportRangeKeyRef.current !== reportRangeKey) {
        reportRangeKeyRef.current = reportRangeKey;
        setHomeData(null);
      }
      const branchContext = captureBranchContextRequest(requestBranchId);
      const isCurrent = () => requestId === requestEpoch.current && (
        isGlobalView
          ? useBranchStore.getState().viewMode === 'global' && isBranchContextRequestCurrent(branchContext, null)
          : useBranchStore.getState().viewMode === 'branch' &&
            isBranchContextRequestCurrent(branchContext, useBranchStore.getState().activeBranch?.id ?? null)
      );
      const rangeParams = allTime
        ? { include_comparison: false }
        : { from_date: dateRange.from, to_date: dateRange.to, include_comparison: true };
      try {
        if (isGlobalView) {
          try {
            const homeRes = await dashboardAPI.getHome(rangeParams);
            if (!isCurrent()) return;
            setHomeData(extractData<DashboardHomeData>(homeRes) ?? null);
            setGlobalData(null);
            setBranchData(null);
          } catch (homeErr) {
            const res = await dashboardAPI.getGlobalAnalytics();
            if (!isCurrent()) return;
            setGlobalData((extractData<GlobalAnalyticsPayload>(res) ?? {}) as GlobalAnalyticsPayload);
            setHomeData(null);
            setBranchData(null);
            if (!res) throw homeErr;
          }
        } else if (branchMode === 'operations' && activeBranch?.id) {
          try {
            const homeRes = await dashboardAPI.getHome({ ...rangeParams, branch_id: activeBranch.id });
            if (!isCurrent()) return;
            setHomeData(extractData<DashboardHomeData>(homeRes) ?? null);
            setBranchData(null);
            setGlobalData(null);
          } catch (homeErr) {
            const res = await dashboardAPI.getBranchOperational({ branch_id: activeBranch.id });
            if (!isCurrent()) return;
            setBranchData((extractData<BranchOperationalPayload>(res) ?? {}) as BranchOperationalPayload);
            setHomeData(null);
            setGlobalData(null);
            if (!res) throw homeErr;
          }
        } else {
          setGlobalData(null);
          setBranchData(null);
          setHomeData(null);
        }
        if (isCurrent()) setLastUpdatedAt(new Date());
      } catch (err) {
        if (isCurrent()) setError(normalizeApiError(err).message);
      } finally {
        if (requestId === requestEpoch.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isGlobalView, branchMode, activeBranch, allTime, dateRange],
  );

  useEffect(() => {
    if (!isFocused || (canAttachSessionCredentials() && !branchContextReady)) return;
    void refreshNow();
  }, [refreshNow, isFocused, branchContextReady]);

  useEffect(() => {
    if (!isFocused || (canAttachSessionCredentials() && !branchContextReady)) return;
    const id = setInterval(() => {
      void refreshNow({ silent: true });
    }, 30000);
    return () => clearInterval(id);
  }, [refreshNow, isFocused, branchContextReady]);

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
    : branchMode === 'operations'
      ? tx('تشغيل الفرع — مؤشرات اليوم، الوردية، والتنبيهات.')
      : branchMode === 'cashier'
        ? tx('ورديتك ومبيعاتك في هذا الفرع.')
        : tx('اختصارات العمل السريعة حسب صلاحياتك وسياق الفرع.');

  return (
    <AppScreen
      title={pageTitle}
      subtitle={pageSubtitle}
      noHeader
      scroll
      refreshing={refreshing}
      onRefresh={onRefresh}
      contentStyle={{ width: '100%', maxWidth: 1280, alignSelf: 'center', padding: 0, gap: spacing.lg }}
    >
      {isGlobalView ? (
        <GlobalDashboardView
          data={globalData}
          homeData={homeData}
          dateRange={dateRange}
          allTime={allTime}
          onChangeFrom={(from) => setDateRange((current) => ({ from, to: current.to && current.to < from ? from : current.to }))}
          onChangeTo={(to) => setDateRange((current) => ({ from: current.from && current.from > to ? to : current.from, to }))}
          onApplyPreset={(range) => setDateRange(range)}
          onToggleAllTime={() => setAllTime((value) => !value)}
          loading={loading}
          error={error}
          shell={shell}
          navigation={navigation}
          onRetry={() => void refreshNow()}
        />
      ) : branchMode === 'cashier' ? (
        <CashierDashboardView shell={shell} navigation={navigation} />
      ) : isWaiterRole ? (
        <WaiterDashboardView shell={shell} navigation={navigation} />
      ) : isKitchenRole ? (
        <KitchenDashboardView shell={shell} navigation={navigation} />
      ) : branchMode === 'shortcuts' ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
          <DashboardHero
            eyebrow={activeBranch?.name ?? tx('مساحة العمل')}
            title={user?.name ? `${tx('مرحباً')}، ${user.name}` : pageTitle}
            subtitle={pageSubtitle}
            scopeBadges={
              activeBranch?.name ? (
                <DashboardScopePill variant="hero" label={activeBranch.name} dotColor={c.accent} />
              ) : undefined
            }
            lastUpdatedLabel={shell.lastUpdatedLabel}
            isLoading={false}
            onRefresh={shell.onRefresh}
          />
        </View>
      ) : (
        <BranchDashboardView
          data={branchData}
          homeData={homeData}
          dateRange={dateRange}
          allTime={allTime}
          onChangeFrom={(from) => setDateRange((current) => ({ from, to: current.to && current.to < from ? from : current.to }))}
          onChangeTo={(to) => setDateRange((current) => ({ from: current.from && current.from > to ? to : current.from, to }))}
          onApplyPreset={(range) => setDateRange(range)}
          onToggleAllTime={() => setAllTime((value) => !value)}
          loading={loading}
          error={error}
          shell={shell}
          navigation={navigation}
          onRetry={() => void refreshNow()}
        />
      )}
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl }}>
        <DashboardShortcutsHub navigation={navigation} />
      </View>
    </AppScreen>
  );
}
