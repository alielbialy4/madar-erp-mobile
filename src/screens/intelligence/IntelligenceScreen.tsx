import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet, AppScreen, ModuleHeader } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppChip,
  AppDateRangePicker,
  AppInput,
  AppTabs,
  AppText as Text,
} from '@/components/ui';
import {
  AppEmptyState,
  AppErrorState,
  AppLoadingState,
  useToast,
} from '@/components/feedback';
import { DenseRow, MadarSurface, MetricBlock } from '@/components/madar';
import {
  intelligenceAPI,
  type IntelligenceInsight,
  type IntelligenceOverviewData,
  type IntelligencePeriod,
  type IntelligenceRecommendation,
  type IntelligenceScopeParam,
  type RecommendationActionRecord,
  type RecommendationActionState,
} from '@/api/intelligence';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { canUseGlobalView, hasFeature, hasPermission } from '@/utils/permissions';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import {
  dateToLocalDateString,
  formatPlainYmd,
  parseIsoDateLocal,
  todayLocalDateString,
} from '@/utils/dateLocal';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

const PERIODS: IntelligencePeriod[] = [
  'TODAY',
  'YESTERDAY',
  'THIS_WEEK',
  'THIS_MONTH',
  'LAST_30_DAYS',
];

type WorkspaceId = 'overview' | 'sales' | 'branches' | 'menu' | 'follow-up';

type UiScope =
  | { kind: 'single'; branchId: string }
  | { kind: 'global' }
  | { kind: 'selected'; branchIds: string[] };

function shiftPlainYmd(ymd: string, deltaDays: number): string {
  const base = parseIsoDateLocal(ymd);
  const shifted = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
  return dateToLocalDateString(shifted);
}

function diffDaysInclusive(fromYmd: string, toYmd: string): number {
  const a = parseIsoDateLocal(fromYmd);
  const b = parseIsoDateLocal(toYmd);
  const ms = b.getTime() - a.getTime();
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

function presetRange(period: IntelligencePeriod): { from: string; to: string } {
  const todayStr = todayLocalDateString();
  const now = parseIsoDateLocal(todayStr);
  if (period === 'YESTERDAY') {
    const y = shiftPlainYmd(todayStr, -1);
    return { from: y, to: y };
  }
  if (period === 'THIS_WEEK') {
    const dow = now.getDay();
    const diffToSat = (dow + 1) % 7;
    const sat = shiftPlainYmd(todayStr, -diffToSat);
    return { from: sat, to: todayStr };
  }
  if (period === 'THIS_MONTH') {
    return {
      from: formatPlainYmd({ year: now.getFullYear(), month: now.getMonth() + 1, day: 1 }),
      to: todayStr,
    };
  }
  if (period === 'LAST_30_DAYS') {
    return { from: shiftPlainYmd(todayStr, -29), to: todayStr };
  }
  return { from: todayStr, to: todayStr };
}

function precedingRange(range: { from: string; to: string }): { from: string; to: string } {
  if (!range.from || !range.to) return { from: '', to: '' };
  const len = diffDaysInclusive(range.from, range.to);
  const prevTo = shiftPlainYmd(range.from, -1);
  const prevFrom = shiftPlainYmd(prevTo, -(len - 1));
  return { from: prevFrom, to: prevTo };
}

function buildOverviewParams(
  uiScope: UiScope,
  period: IntelligencePeriod,
  currentRange: { from: string; to: string },
  comparisonRange: { from: string; to: string },
) {
  const isCustomOrLast30 = period === 'CUSTOM' || period === 'LAST_30_DAYS';
  const effectiveFrom =
    currentRange.from || (period === 'LAST_30_DAYS' ? shiftPlainYmd(todayLocalDateString(), -29) : '');
  const effectiveTo =
    currentRange.to || (period === 'LAST_30_DAYS' ? todayLocalDateString() : '');

  const base: {
    scope: IntelligenceScopeParam;
    period: IntelligencePeriod;
    branch_id?: string;
    branch_ids?: string[];
    from?: string;
    to?: string;
    compare_from?: string;
    compare_to?: string;
  } = {
    scope: 'GLOBAL',
    period: period === 'LAST_30_DAYS' ? 'CUSTOM' : period,
    ...(isCustomOrLast30 && effectiveFrom && effectiveTo
      ? { from: effectiveFrom, to: effectiveTo }
      : {}),
    ...(comparisonRange.from && comparisonRange.to
      ? { compare_from: comparisonRange.from, compare_to: comparisonRange.to }
      : {}),
  };

  if (uiScope.kind === 'single') {
    return { ...base, scope: 'SINGLE' as const, branch_id: uiScope.branchId };
  }
  if (uiScope.kind === 'selected') {
    return { ...base, scope: 'SELECTED' as const, branch_ids: uiScope.branchIds };
  }
  return { ...base, scope: 'GLOBAL' as const };
}

function hasMetricValue(metric?: { value?: number | null; state?: string } | null): boolean {
  return metric?.value != null && metric.state !== 'DATA_UNAVAILABLE' && Number.isFinite(Number(metric.value));
}

function formatSignedPct(pct?: number | null): string | null {
  if (pct == null || !Number.isFinite(pct)) return null;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

function RecommendationActionCard({
  item,
  canManage,
}: {
  item: IntelligenceRecommendation;
  canManage: boolean;
}) {
  const c = useColors();
  const { t } = useTranslation();
  const toast = useToast();
  const [record, setRecord] = useState<RecommendationActionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dismissOpen, setDismissOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    intelligenceAPI
      .getRecommendationActions(item.id)
      .then((res) => {
        if (active) setRecord(res);
      })
      .catch(() => {
        if (active) {
          setRecord({
            recommendation_id: item.id,
            state: 'NEW',
            recommendation_snapshot: item,
            history: [],
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [item]);

  const handleTransition = async (
    nextState: Exclude<RecommendationActionState, 'NEW'>,
    dismissReason?: string,
  ) => {
    setSaving(true);
    try {
      const updated = await intelligenceAPI.updateRecommendationState(
        item,
        nextState,
        dismissReason,
      );
      setRecord(updated);
      setDismissOpen(false);
      setReason('');
      toast.show(t(`intelligence.recommendations.state.${nextState}`), 'success');
    } catch (err) {
      toast.show(normalizeApiError(err).message || t('intelligence.recommendations.actionError'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const currentState = record?.state ?? 'NEW';
  const stateTone =
    currentState === 'COMPLETED'
      ? 'success'
      : currentState === 'UNDER_REVIEW'
        ? 'warning'
        : currentState === 'DISMISSED'
          ? 'neutral'
          : 'info';

  return (
    <MadarSurface style={{ gap: spacing.sm }}>
      <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm }]}>
        <View style={[flexRow, { flex: 1, gap: spacing.sm, alignItems: 'center' }]}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: radius.md,
              backgroundColor: c.softPrimary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialIcons name="lightbulb-outline" size={18} color={c.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: typography.body, color: c.text, ...textStart }}>
              {t('intelligence.recommendations.basketPair.shortAction', {
                anchor: item.products.anchor_name,
                attached: item.products.attached_name,
                branch: item.target_branch?.name ?? '',
                defaultValue: `${item.products.anchor_name} + ${item.products.attached_name}`,
              })}
            </Text>
            {item.target_branch?.name ? (
              <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                {item.target_branch.name}
              </Text>
            ) : null}
          </View>
        </View>
        {!loading ? (
          <AppBadge
            label={t(`intelligence.recommendations.state.${currentState}`, {
              defaultValue: currentState,
            })}
            tone={stateTone}
          />
        ) : null}
      </View>

      <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
        {t('intelligence.recommendations.basketPair.evidence', {
          anchor: item.products.anchor_name,
          attached: item.products.attached_name,
          pairCount: String(item.evidence?.pair_count ?? 0),
          anchorBaskets: String(item.evidence?.anchor_baskets ?? 0),
          currentRate: `${Number(item.evidence?.current_rate ?? 0).toFixed(1)}%`,
          defaultValue: `${item.evidence?.pair_count ?? 0} / ${item.evidence?.anchor_baskets ?? 0} (${Number(item.evidence?.current_rate ?? 0).toFixed(1)}%)`,
        })}
      </Text>

      <View style={[flexRow, { gap: spacing.md, flexWrap: 'wrap' }]}>
        <View
          style={{
            flex: 1,
            minWidth: 120,
            padding: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: c.surfaceMuted,
            borderWidth: 1,
            borderColor: c.borderSubtle,
          }}
        >
          <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
            {t('intelligence.recommendations.currentRate', { defaultValue: 'المعدل الحالي' })}
          </Text>
          <Text numeric style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text }}>
            {`${Number(item.evidence?.current_rate ?? 0).toFixed(1)}%`}
          </Text>
        </View>
        <View
          style={{
            flex: 1,
            minWidth: 120,
            padding: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: c.surfaceMuted,
            borderWidth: 1,
            borderColor: c.borderSubtle,
          }}
        >
          <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
            {t('intelligence.recommendations.peerRate', { defaultValue: 'المعدل المرجعي' })}
          </Text>
          <Text numeric style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.primary }}>
            {`${Number(item.evidence?.benchmark_rate ?? 0).toFixed(1)}%`}
          </Text>
        </View>
      </View>

      <View style={[flexRow, { gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' }]}>
        <AppChip
          label={t('intelligence.recommendations.details', { defaultValue: 'التفاصيل' })}
          active={showDetails}
          onPress={() => setShowDetails((v) => !v)}
        />
        {record?.history && record.history.length > 0 ? (
          <AppChip
            label={`${t('intelligence.recommendations.actionHistory', { defaultValue: 'سجل الإجراءات' })} (${record.history.length})`}
            active={showHistory}
            onPress={() => setShowHistory((v) => !v)}
          />
        ) : null}
      </View>

      {showDetails ? (
        <View
          style={{
            padding: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: c.surfaceMuted,
            gap: 4,
          }}
        >
          <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
            {t('intelligence.recommendations.basketPair.benchmark', {
              rate: `${Number(item.evidence?.benchmark_rate ?? 0).toFixed(1)}%`,
              gap: Number(item.evidence?.gap_pp ?? 0).toFixed(1),
            })}
          </Text>
          {item.explanation_key ? (
            <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
              {t(item.explanation_key)}
            </Text>
          ) : null}
        </View>
      ) : null}

      {showHistory && record?.history?.length ? (
        <View
          style={{
            padding: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: c.surfaceMuted,
            gap: 6,
          }}
        >
          {record.history.map((entry) => (
            <View key={entry.id} style={{ gap: 2 }}>
              <Text style={{ fontSize: typography.caption, color: c.text, fontFamily: fonts.medium, ...textStart }}>
                {t('intelligence.recommendations.historyTransition', {
                  from: t(`intelligence.recommendations.state.${entry.old_state}`),
                  to: t(`intelligence.recommendations.state.${entry.new_state}`),
                  user: entry.actor?.name || t('intelligence.recommendations.unknownUser'),
                  date: entry.created_at ? entry.created_at.slice(0, 16).replace('T', ' ') : '—',
                })}
              </Text>
              {entry.reason ? (
                <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                  {t('intelligence.recommendations.dismissReasonValue', { reason: entry.reason })}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {canManage && !loading && (currentState === 'NEW' || currentState === 'UNDER_REVIEW') ? (
        <View style={{ gap: spacing.sm }}>
          <View style={[flexRow, { gap: spacing.sm, flexWrap: 'wrap' }]}>
            {currentState === 'NEW' ? (
              <AppButton
                title={t('intelligence.recommendations.reviewAction', { defaultValue: 'بدء المراجعة' })}
                size="sm"
                variant="primary"
                loading={saving}
                onPress={() => void handleTransition('UNDER_REVIEW')}
              />
            ) : null}
            <AppButton
              title={t('intelligence.recommendations.completeAction', { defaultValue: 'تم التنفيذ' })}
              size="sm"
              variant={currentState === 'UNDER_REVIEW' ? 'primary' : 'secondary'}
              loading={saving}
              onPress={() => void handleTransition('COMPLETED')}
            />
            <AppButton
              title={t('intelligence.recommendations.dismissAction', { defaultValue: 'استبعاد' })}
              size="sm"
              variant="ghost"
              disabled={saving}
              onPress={() => setDismissOpen((v) => !v)}
            />
          </View>

          {dismissOpen ? (
            <View
              style={{
                padding: spacing.sm,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.border,
                backgroundColor: c.surfaceMuted,
                gap: spacing.sm,
              }}
            >
              <AppInput
                label={t('intelligence.recommendations.dismissReason', { defaultValue: 'سبب الاستبعاد' })}
                value={reason}
                onChangeText={setReason}
                multiline
              />
              <View style={[flexRow, { gap: spacing.sm }]}>
                <AppButton
                  title={t('intelligence.recommendations.confirmDismiss', { defaultValue: 'تأكيد الاستبعاد' })}
                  size="sm"
                  variant="danger"
                  loading={saving}
                  onPress={() => void handleTransition('DISMISSED', reason.trim() || undefined)}
                />
                <AppButton
                  title={t('intelligence.recommendations.cancelAction', { defaultValue: 'إلغاء' })}
                  size="sm"
                  variant="ghost"
                  disabled={saving}
                  onPress={() => {
                    setDismissOpen(false);
                    setReason('');
                  }}
                />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </MadarSurface>
  );
}

export function IntelligenceScreen({
  navigation,
}: {
  navigation: {
    goBack: () => void;
    canGoBack?: () => boolean;
    navigate: (screen: string, params?: Record<string, unknown>) => void;
  };
}) {
  const c = useColors();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);

  const isGlobalView = Boolean(viewMode === 'global' && canUseGlobalView(user));
  const effectiveBranchId = activeBranch?.id ? String(activeBranch.id) : '';
  const canManageRecs = hasPermission(user, 'manage_intelligence_recommendations');
  const canViewTargets = hasFeature(user, 'intelligence_targets');

  const [period, setPeriod] = useState<IntelligencePeriod>('TODAY');
  const [currentRange, setCurrentRange] = useState<{ from: string; to: string }>(() =>
    presetRange('TODAY'),
  );
  const [comparisonRange, setComparisonRange] = useState<{ from: string; to: string }>(() =>
    precedingRange(presetRange('TODAY')),
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [branchSheetOpen, setBranchSheetOpen] = useState(false);
  const [compareDatesOpen, setCompareDatesOpen] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceId>('overview');

  const [data, setData] = useState<IntelligenceOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const accessibleBranches = useMemo(
    () =>
      (branches ?? [])
        .filter((b) => Boolean(b?.id))
        .map((b) => ({ id: String(b.id), name: b.name || String(b.id) })),
    [branches],
  );

  const uiScope: UiScope | null = useMemo(() => {
    if (!isGlobalView) {
      return effectiveBranchId ? { kind: 'single', branchId: effectiveBranchId } : null;
    }
    if (selectedIds.length === 1) return { kind: 'single', branchId: selectedIds[0] };
    if (selectedIds.length > 1) return { kind: 'selected', branchIds: selectedIds };
    return { kind: 'global' };
  }, [effectiveBranchId, isGlobalView, selectedIds]);

  const queryParams = useMemo(
    () => (uiScope ? buildOverviewParams(uiScope, period, currentRange, comparisonRange) : null),
    [comparisonRange, currentRange, period, uiScope],
  );

  const loadOverview = useCallback(async () => {
    if (!queryParams) {
      setLoading(false);
      return;
    }
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const res = await intelligenceAPI.overview(queryParams);
      if (seq !== requestSeq.current) return;
      setData(res);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(normalizeApiError(err).message || t('intelligence.error.body'));
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [queryParams, t]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const selectPreset = (next: IntelligencePeriod) => {
    const r = presetRange(next);
    setPeriod(next);
    setCurrentRange(r);
    setComparisonRange(precedingRange(r));
  };

  const applyCustomRange = (from: string, to: string) => {
    const r = { from, to };
    setCurrentRange(r);
    setPeriod('CUSTOM');
    setComparisonRange(precedingRange(r));
  };

  const scopeLabel = useMemo(() => {
    if (!isGlobalView) {
      return activeBranch?.name || t('intelligence.scope.singleBranch');
    }
    if (selectedIds.length > 1) {
      return t('intelligence.scope.selectedCount', { count: selectedIds.length });
    }
    if (selectedIds.length === 1) {
      return (
        accessibleBranches.find((b) => b.id === selectedIds[0])?.name ||
        t('intelligence.scope.singleBranch')
      );
    }
    return t('intelligence.scope.allBranches');
  }, [accessibleBranches, activeBranch?.name, isGlobalView, selectedIds, t]);

  const workspaceTabs = useMemo(
    () => [
      { key: 'overview', label: t('intelligence.owner.shortNav.overview', { defaultValue: 'نظرة عامة' }) },
      { key: 'sales', label: t('intelligence.owner.shortNav.sales', { defaultValue: 'المبيعات' }) },
      { key: 'branches', label: t('intelligence.owner.shortNav.branches', { defaultValue: 'الفروع' }) },
      { key: 'menu', label: t('intelligence.owner.shortNav.products', { defaultValue: 'الأصناف' }) },
      { key: 'follow-up', label: t('intelligence.owner.shortNav.actions', { defaultValue: 'المتابعة' }) },
    ],
    [t],
  );

  const metrics = data?.sections?.financial_core?.payload?.metrics;
  const drivers = data?.sections?.sales_change_drivers?.payload;
  const paceMetrics = data?.sections?.sales_pace?.payload?.metrics;
  const attentionList: IntelligenceInsight[] =
    data?.sections?.attention?.payload?.items ?? data?.insights ?? [];
  const trendDays = data?.sections?.daily_sales_trend?.payload?.days ?? [];
  const channelModes = useMemo(
    () => Object.values(data?.sections?.channel_intelligence?.payload?.modes ?? {}),
    [data?.sections?.channel_intelligence?.payload?.modes],
  );
  const branchRows = data?.sections?.branch_depth?.payload?.branches ?? [];
  const topSelling = data?.sections?.product_movement?.payload?.top_selling ?? [];
  const risingProducts = data?.sections?.product_movement?.payload?.rising ?? [];
  const decliningProducts = data?.sections?.product_movement?.payload?.declining ?? [];
  const pairOpportunities = data?.sections?.basket_opportunity?.payload?.items ?? [];
  const recommendations = useMemo(
    () =>
      (data?.sections?.recommendations?.payload?.items ?? []).filter(
        (item) =>
          !item.eligibility?.state || item.eligibility?.state === 'ELIGIBLE',
      ),
    [data?.sections?.recommendations?.payload?.items],
  );

  const netSalesVal = hasMetricValue(metrics?.NET_SALES) ? Number(metrics!.NET_SALES!.value) : null;
  const grossSalesVal = hasMetricValue(metrics?.GROSS_SALES)
    ? Number(metrics!.GROSS_SALES!.value)
    : null;
  const ordersVal = hasMetricValue(metrics?.ORDER_COUNT)
    ? Number(metrics!.ORDER_COUNT!.value)
    : null;
  const avgTicketVal = hasMetricValue(metrics?.AVERAGE_TICKET)
    ? Number(metrics!.AVERAGE_TICKET!.value)
    : null;
  const refundsVal = hasMetricValue(metrics?.REFUND_AMOUNT)
    ? Number(metrics!.REFUND_AMOUNT!.value)
    : null;
  const discountsVal = hasMetricValue(metrics?.DISCOUNT_AMOUNT)
    ? Number(metrics!.DISCOUNT_AMOUNT!.value)
    : null;

  const netDeltaPct =
    drivers?.sales?.net_sales?.percentage_change ??
    metrics?.NET_SALES?.comparison?.percent_delta ??
    null;
  const netDeltaLabel = formatSignedPct(netDeltaPct);

  const maxTrendSales = useMemo(() => {
    const vals = trendDays
      .map((d) => (typeof d.net_sales === 'number' && Number.isFinite(d.net_sales) ? d.net_sales : 0))
      .filter((n) => n > 0);
    return vals.length ? Math.max(...vals) : 1;
  }, [trendDays]);

  const toggleBranchSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <AppScreen title={t('intelligence.owner.title')} noHeader scroll>
      <ModuleHeader
        eyebrow={`MADAR ${t('intelligence.title')}`}
        title={t('intelligence.owner.title')}
        subtitle={`${scopeLabel}${data?.period?.from && data?.period?.to ? ` · ${data.period.from} → ${data.period.to}` : ''}`}
        onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
        onRefresh={() => void loadOverview()}
        refreshing={loading}
        actions={
          canViewTargets ? (
            <AppButton
              title={t('intelligence.targets.title')}
              icon={<MaterialIcons name="track-changes" size={16} color={c.text} />}
              size="sm"
              variant="secondary"
              onPress={() => navigation.navigate('IntelligenceTargets')}
            />
          ) : undefined
        }
      />

      <View style={{ gap: spacing.md }}>
        {/* Scope & Period Control Bar */}
        <MadarSurface style={{ gap: spacing.sm }}>
          <View
            style={[
              flexRow,
              {
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: spacing.sm,
              },
            ]}
          >
            <View style={[flexRow, { alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }]}>
              <MaterialIcons name="domain" size={17} color={c.primary} />
              <Text style={{ fontSize: typography.caption, color: c.textMuted }}>
                {t('intelligence.scope.selectBranches')}:
              </Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
                {scopeLabel}
              </Text>
              {isGlobalView && accessibleBranches.length > 1 ? (
                <AppButton
                  title={t('intelligence.scope.refine')}
                  size="sm"
                  variant="secondary"
                  onPress={() => setBranchSheetOpen(true)}
                />
              ) : null}
            </View>

            <AppButton
              title={t('intelligence.period.customizeComparison')}
              icon={<MaterialIcons name="date-range" size={16} color={c.text} />}
              size="sm"
              variant={compareDatesOpen || period === 'CUSTOM' ? 'secondary' : 'ghost'}
              onPress={() => setCompareDatesOpen((v) => !v)}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[flexRow, { gap: spacing.xs }]}
          >
            {PERIODS.map((p) => (
              <AppChip
                key={p}
                label={t(`intelligence.period.${p}`)}
                active={period === p}
                onPress={() => selectPreset(p)}
              />
            ))}
            {period === 'CUSTOM' ? (
              <AppChip
                label={`${currentRange.from} → ${currentRange.to}`}
                active
                onPress={() => setCompareDatesOpen(true)}
              />
            ) : null}
          </ScrollView>

          {compareDatesOpen ? (
            <View
              style={[
                isWide ? flexRow : { flexDirection: 'column' },
                { gap: spacing.sm, paddingTop: spacing.xs },
              ]}
            >
              <View style={{ flex: 1 }}>
                <AppDateRangePicker
                  title={t('reports.common.comparison.currentPeriod')}
                  fromDate={currentRange.from}
                  toDate={currentRange.to}
                  onChangeFrom={(from) => applyCustomRange(from, currentRange.to || from)}
                  onChangeTo={(to) => applyCustomRange(currentRange.from || to, to)}
                  onApplyRange={applyCustomRange}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppDateRangePicker
                  title={t('reports.common.comparison.compareRangeLabel')}
                  fromDate={comparisonRange.from}
                  toDate={comparisonRange.to}
                  onChangeFrom={(from) =>
                    setComparisonRange((prev) => ({ from, to: prev.to || from }))
                  }
                  onChangeTo={(to) =>
                    setComparisonRange((prev) => ({ from: prev.from || to, to }))
                  }
                  onApplyRange={(from, to) => setComparisonRange({ from, to })}
                />
              </View>
            </View>
          ) : null}
        </MadarSurface>

        {/* 5 Workspace Tabs */}
        <AppTabs
          tabs={workspaceTabs}
          activeKey={workspace}
          onChange={(k) => setWorkspace(k as WorkspaceId)}
        />

        {error ? (
          <AppErrorState
            title={t('intelligence.error.title')}
            message={error}
            retryLabel={t('intelligence.error.retry')}
            onRetry={() => void loadOverview()}
          />
        ) : null}

        {loading && !data ? (
          <AppLoadingState message={t('intelligence.loading.refreshing')} />
        ) : null}

        {data ? (
          <>
            {/* WORKSPACE 1: OVERVIEW */}
            {workspace === 'overview' ? (
              <View style={{ gap: spacing.md }}>
                {/* Deep Navy Net Sales Performance Hero */}
                <View
                  style={{
                    borderRadius: radius.xl,
                    backgroundColor: c.sidebar,
                    padding: spacing.lg,
                    gap: spacing.md,
                    borderWidth: 1,
                    borderColor: c.sidebarBorder,
                  }}
                >
                  <View
                    style={[
                      flexRow,
                      {
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: typography.caption,
                        fontFamily: fonts.bold,
                        color: c.sidebarTextMuted,
                      }}
                    >
                      {t('intelligence.hero.netSales')}
                    </Text>
                    <View
                      style={{
                        paddingHorizontal: spacing.sm,
                        paddingVertical: 4,
                        borderRadius: radius.pill,
                        backgroundColor: c.sidebarAccent,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: typography.caption,
                          color: c.sidebarForeground,
                          fontFamily: fonts.medium,
                        }}
                      >
                        {`${period === 'CUSTOM' ? `${currentRange.from} → ${currentRange.to}` : t(`intelligence.period.${period}`)} · ${scopeLabel}`}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      flexRow,
                      { alignItems: 'baseline', gap: spacing.sm, flexWrap: 'wrap' },
                    ]}
                  >
                    <Text
                      numeric
                      style={{
                        fontFamily: fonts.extraBold,
                        fontSize: 30,
                        color: c.onPrimary,
                      }}
                    >
                      {netSalesVal != null ? money(netSalesVal) : '—'}
                    </Text>
                    {netDeltaLabel ? (
                      <AppBadge
                        label={netDeltaLabel}
                        tone={
                          (netDeltaPct ?? 0) > 0
                            ? 'success'
                            : (netDeltaPct ?? 0) < 0
                              ? 'danger'
                              : 'neutral'
                        }
                      />
                    ) : (
                      <Text style={{ fontSize: typography.caption, color: c.sidebarTextMuted }}>
                        {t('intelligence.hero.noReliableComparison')}
                      </Text>
                    )}
                  </View>

                  <View
                    style={[
                      flexRow,
                      {
                        gap: spacing.md,
                        flexWrap: 'wrap',
                        paddingTop: spacing.sm,
                        borderTopWidth: 1,
                        borderTopColor: c.sidebarBorder,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 140 }}>
                      <Text style={{ fontSize: typography.caption, color: c.sidebarTextMuted }}>
                        {t('intelligence.hero.orders')}
                      </Text>
                      <Text
                        numeric
                        style={{
                          fontFamily: fonts.bold,
                          fontSize: typography.h3,
                          color: c.onPrimary,
                        }}
                      >
                        {ordersVal != null ? String(ordersVal) : '—'}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 140 }}>
                      <Text style={{ fontSize: typography.caption, color: c.sidebarTextMuted }}>
                        {t('intelligence.hero.averageTicket')}
                      </Text>
                      <Text
                        numeric
                        style={{
                          fontFamily: fonts.bold,
                          fontSize: typography.h3,
                          color: c.onPrimary,
                        }}
                      >
                        {avgTicketVal != null ? money(avgTicketVal) : '—'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Sales Pace (when TODAY) & Financial Ledger */}
                <View
                  style={[
                    isWide ? flexRow : { flexDirection: 'column' },
                    { gap: spacing.md, alignItems: 'stretch' },
                  ]}
                >
                  {period === 'TODAY' && paceMetrics?.SALES_PACE ? (
                    <MadarSurface style={{ flex: 1, gap: spacing.sm }}>
                      <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                        <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text }}>
                          {t('intelligence.pace.title', { defaultValue: 'وتيرة المبيعات مقابل المعتاد' })}
                        </Text>
                        {paceMetrics.SALES_PACE.classification ? (
                          <AppBadge
                            label={t(
                              `intelligence.pace.classification.${paceMetrics.SALES_PACE.classification}`,
                              { defaultValue: paceMetrics.SALES_PACE.classification },
                            )}
                            tone={
                              paceMetrics.SALES_PACE.classification === 'ABOVE_USUAL'
                                ? 'success'
                                : paceMetrics.SALES_PACE.classification === 'BELOW_USUAL'
                                  ? 'warning'
                                  : 'info'
                            }
                          />
                        ) : null}
                      </View>
                      <View style={[flexRow, { gap: spacing.md, flexWrap: 'wrap' }]}>
                        <MetricBlock
                          label={t('intelligence.targets.actual', { defaultValue: 'الفعلي' })}
                          value={
                            paceMetrics.SALES_PACE.actual != null
                              ? money(paceMetrics.SALES_PACE.actual)
                              : '—'
                          }
                        />
                        <MetricBlock
                          label={t('intelligence.targets.usual', { defaultValue: 'المعتاد' })}
                          value={
                            paceMetrics.SALES_PACE.expected != null
                              ? money(paceMetrics.SALES_PACE.expected)
                              : '—'
                          }
                        />
                      </View>
                    </MadarSurface>
                  ) : null}

                  <MadarSurface style={{ flex: 1, gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.financialContext.title')}
                    </Text>
                    <DenseRow
                      primary={t('intelligence.financialContext.grossSales')}
                      secondary={t('intelligence.financialContext.grossNote')}
                      trailing={
                        <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                          {grossSalesVal != null ? money(grossSalesVal) : '—'}
                        </Text>
                      }
                    />
                    <DenseRow
                      primary={t('intelligence.financialContext.refundAmount')}
                      secondary={t('intelligence.financialContext.refundNote')}
                      trailing={
                        <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                          {refundsVal != null ? money(refundsVal) : '—'}
                        </Text>
                      }
                    />
                    <DenseRow
                      primary={t('intelligence.financialContext.discountAmount')}
                      secondary={t('intelligence.financialContext.discountNote')}
                      showDivider={false}
                      trailing={
                        <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                          {discountsVal != null ? money(discountsVal) : '—'}
                        </Text>
                      }
                    />
                  </MadarSurface>
                </View>

                {/* Attention Observations Summary */}
                <MadarSurface style={{ gap: spacing.sm }}>
                  <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                    <View style={{ gap: 2 }}>
                      <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                        {t('intelligence.attention.sectionTitle')}
                      </Text>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                        {attentionList.length
                          ? t('intelligence.owner.followUpNow')
                          : t('intelligence.attention.stable.title')}
                      </Text>
                    </View>
                    {attentionList.length > 0 ? (
                      <AppBadge label={String(attentionList.length)} tone="warning" />
                    ) : (
                      <AppBadge label="OK" tone="success" />
                    )}
                  </View>

                  {attentionList.length > 0 ? (
                    attentionList.slice(0, 4).map((obs, idx) => (
                      <DenseRow
                        key={`${obs.key}-${idx}`}
                        primary={t(`intelligence.attention.items.${obs.key}.title`, {
                          defaultValue: obs.key.replace(/_/g, ' '),
                        })}
                        secondary={
                          obs.category ||
                          obs.classification ||
                          t('intelligence.owner.shortNav.actions')
                        }
                        meta={
                          obs.evidence?.current != null ? String(obs.evidence.current) : undefined
                        }
                        onPress={() => setWorkspace('follow-up')}
                      />
                    ))
                  ) : (
                    <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
                      {t('intelligence.attention.stable.body')}
                    </Text>
                  )}
                </MadarSurface>

                {/* Daily Sales Trend Bar Chart */}
                <MadarSurface style={{ gap: spacing.sm }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                    {t('intelligence.dailySales.title', { defaultValue: 'اتجاه المبيعات اليومي' })}
                  </Text>
                  {trendDays.length === 0 ? (
                    <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
                      {t('intelligence.empty.body')}
                    </Text>
                  ) : (
                    <View style={{ gap: spacing.xs }}>
                      {trendDays.slice(-14).map((day) => {
                        const val = typeof day.net_sales === 'number' ? Math.max(0, day.net_sales) : 0;
                        const pct = Math.min(100, Math.round((val / maxTrendSales) * 100));
                        return (
                          <View
                            key={day.date}
                            style={[flexRow, { alignItems: 'center', gap: spacing.sm }]}
                          >
                            <Text
                              numeric
                              style={{
                                width: 88,
                                fontSize: typography.caption,
                                color: c.textMuted,
                                ...textLtr,
                              }}
                            >
                              {day.date}
                            </Text>
                            <View
                              style={{
                                flex: 1,
                                height: 10,
                                borderRadius: radius.pill,
                                backgroundColor: c.surfaceMuted,
                                overflow: 'hidden',
                              }}
                            >
                              <View
                                style={{
                                  width: `${pct}%`,
                                  height: '100%',
                                  borderRadius: radius.pill,
                                  backgroundColor: c.primary,
                                }}
                              />
                            </View>
                            <Text
                              numeric
                              style={{
                                minWidth: 84,
                                textAlign: 'right',
                                fontFamily: fonts.bold,
                                fontSize: typography.caption,
                                color: c.text,
                              }}
                            >
                              {day.net_sales != null ? money(day.net_sales) : '—'}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </MadarSurface>
              </View>
            ) : null}

            {/* WORKSPACE 2: SALES */}
            {workspace === 'sales' ? (
              <View style={{ gap: spacing.md }}>
                <MadarSurface style={{ gap: spacing.sm }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                    {t('intelligence.owner.sales.title')}
                  </Text>
                  <View style={[flexRow, { gap: spacing.md, flexWrap: 'wrap' }]}>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <MetricBlock
                        label={t('intelligence.hero.netSales')}
                        value={netSalesVal != null ? money(netSalesVal) : '—'}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <MetricBlock
                        label={t('intelligence.financialContext.grossSales')}
                        value={grossSalesVal != null ? money(grossSalesVal) : '—'}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <MetricBlock
                        label={t('intelligence.hero.orders')}
                        value={ordersVal != null ? String(ordersVal) : '—'}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <MetricBlock
                        label={t('intelligence.hero.averageTicket')}
                        value={avgTicketVal != null ? money(avgTicketVal) : '—'}
                      />
                    </View>
                  </View>
                </MadarSurface>

                {drivers?.gross_sales_drivers ? (
                  <MadarSurface style={{ gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.salesChange.grossDrivers')}
                    </Text>
                    <DenseRow
                      primary={t('intelligence.salesChange.volumeEffect')}
                      trailing={
                        <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                          {drivers.gross_sales_drivers.order_volume_effect != null
                            ? money(drivers.gross_sales_drivers.order_volume_effect)
                            : '—'}
                        </Text>
                      }
                    />
                    <DenseRow
                      primary={t('intelligence.salesChange.ticketEffect')}
                      trailing={
                        <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                          {drivers.gross_sales_drivers.average_ticket_effect != null
                            ? money(drivers.gross_sales_drivers.average_ticket_effect)
                            : '—'}
                        </Text>
                      }
                    />
                    <DenseRow
                      primary={t('intelligence.salesChange.reconciledGrossChange')}
                      showDivider={false}
                      trailing={
                        <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                          {drivers.gross_sales_drivers.gross_sales_change != null
                            ? money(drivers.gross_sales_drivers.gross_sales_change)
                            : '—'}
                        </Text>
                      }
                    />
                  </MadarSurface>
                ) : null}

                <MadarSurface style={{ gap: spacing.sm }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                    {t('intelligence.dailySales.title', { defaultValue: 'اتجاه المبيعات اليومي' })}
                  </Text>
                  {trendDays.length === 0 ? (
                    <AppEmptyState
                      title={t('intelligence.empty.title', { defaultValue: 'لا توجد بيانات مبيعات' })}
                      message={t('intelligence.empty.body')}
                    />
                  ) : (
                    trendDays.map((day) => (
                      <DenseRow
                        key={day.date}
                        primary={day.date}
                        secondary={
                          day.orders != null
                            ? `${day.orders} ${t('intelligence.hero.orders')}`
                            : undefined
                        }
                        trailing={
                          <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                            {day.net_sales != null ? money(day.net_sales) : '—'}
                          </Text>
                        }
                      />
                    ))
                  )}
                </MadarSurface>
              </View>
            ) : null}

            {/* WORKSPACE 3: BRANCHES & CHANNELS */}
            {workspace === 'branches' ? (
              <View style={{ gap: spacing.md }}>
                <MadarSurface style={{ gap: spacing.sm }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                    {t('intelligence.owner.branches.title')}
                  </Text>
                  {branchRows.length === 0 ? (
                    <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
                      {scopeLabel}
                    </Text>
                  ) : (
                    branchRows.map((b) => {
                      const pct = formatSignedPct(b.percent_delta);
                      return (
                        <DenseRow
                          key={b.branch_id}
                          primary={b.name}
                          secondary={
                            b.orders != null
                              ? `${b.orders} ${t('intelligence.hero.orders')}${b.average_ticket != null ? ` · ${money(b.average_ticket)}` : ''}`
                              : undefined
                          }
                          status={
                            pct ? (
                              <AppBadge
                                label={pct}
                                tone={
                                  (b.percent_delta ?? 0) > 0
                                    ? 'success'
                                    : (b.percent_delta ?? 0) < 0
                                      ? 'danger'
                                      : 'neutral'
                                }
                              />
                            ) : undefined
                          }
                          trailing={
                            <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                              {money(b.net_sales)}
                            </Text>
                          }
                          onPress={
                            isGlobalView
                              ? () => {
                                  setSelectedIds([b.branch_id]);
                                  setWorkspace('overview');
                                }
                              : undefined
                          }
                        />
                      );
                    })
                  )}
                </MadarSurface>

                <MadarSurface style={{ gap: spacing.sm }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                    {t('intelligence.channels.title', { defaultValue: 'قنوات وأنماط الخدمة' })}
                  </Text>
                  {channelModes.length === 0 ? (
                    <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
                      {t('intelligence.empty.body')}
                    </Text>
                  ) : (
                    channelModes.map((mode) => {
                      const sales = mode.metrics?.CHANNEL_SALES?.value;
                      const orders = mode.metrics?.CHANNEL_ORDERS?.value;
                      const share = mode.metrics?.CHANNEL_SHARE?.value;
                      return (
                        <DenseRow
                          key={mode.service_mode}
                          primary={t(`intelligence.orderValue.mode.${mode.service_mode}`, {
                            defaultValue: t(`intelligence.channels.${mode.service_mode}`, {
                              defaultValue: mode.service_mode,
                            }),
                          })}
                          secondary={
                            orders != null
                              ? `${orders} ${t('intelligence.hero.orders')}${share != null ? ` · ${Number(share).toFixed(1)}%` : ''}`
                              : undefined
                          }
                          trailing={
                            <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                              {sales != null ? money(sales) : '—'}
                            </Text>
                          }
                        />
                      );
                    })
                  )}
                </MadarSurface>
              </View>
            ) : null}

            {/* WORKSPACE 4: MENU / PRODUCTS */}
            {workspace === 'menu' ? (
              <View style={{ gap: spacing.md }}>
                <MadarSurface style={{ gap: spacing.sm }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                    {t('intelligence.product.topSelling', { defaultValue: 'الأصناف الأعلى مبيعاً' })}
                  </Text>
                  {topSelling.length === 0 ? (
                    <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
                      {t('intelligence.product.empty')}
                    </Text>
                  ) : (
                    topSelling.map((p, idx) => (
                      <DenseRow
                        key={`${p.product_id ?? idx}`}
                        primary={p.name || `#${p.product_id ?? idx + 1}`}
                        secondary={p.quantity != null ? `${p.quantity} ×` : undefined}
                        trailing={
                          <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                            {p.net_sales != null ? money(p.net_sales) : '—'}
                          </Text>
                        }
                      />
                    ))
                  )}
                </MadarSurface>

                {risingProducts.length > 0 || decliningProducts.length > 0 ? (
                  <View
                    style={[
                      isWide ? flexRow : { flexDirection: 'column' },
                      { gap: spacing.md },
                    ]}
                  >
                    <MadarSurface style={{ flex: 1, gap: spacing.sm }}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                        {t('intelligence.product.rising', { defaultValue: 'أصناف صاعدة' })}
                      </Text>
                      {risingProducts.length === 0 ? (
                        <Text style={{ fontSize: typography.caption, color: c.textMuted }}>—</Text>
                      ) : (
                        risingProducts.map((p, idx) => (
                          <DenseRow
                            key={`rise-${p.product_id ?? idx}`}
                            primary={p.name || `#${idx + 1}`}
                            status={
                              formatSignedPct(p.percent_delta) ? (
                                <AppBadge label={formatSignedPct(p.percent_delta)!} tone="success" />
                              ) : undefined
                            }
                            trailing={
                              <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                                {p.net_sales != null ? money(p.net_sales) : '—'}
                              </Text>
                            }
                          />
                        ))
                      )}
                    </MadarSurface>

                    <MadarSurface style={{ flex: 1, gap: spacing.sm }}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                        {t('intelligence.product.declining', { defaultValue: 'أصناف متراجعة' })}
                      </Text>
                      {decliningProducts.length === 0 ? (
                        <Text style={{ fontSize: typography.caption, color: c.textMuted }}>—</Text>
                      ) : (
                        decliningProducts.map((p, idx) => (
                          <DenseRow
                            key={`dec-${p.product_id ?? idx}`}
                            primary={p.name || `#${idx + 1}`}
                            status={
                              formatSignedPct(p.percent_delta) ? (
                                <AppBadge label={formatSignedPct(p.percent_delta)!} tone="danger" />
                              ) : undefined
                            }
                            trailing={
                              <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                                {p.net_sales != null ? money(p.net_sales) : '—'}
                              </Text>
                            }
                          />
                        ))
                      )}
                    </MadarSurface>
                  </View>
                ) : null}

                {pairOpportunities.length > 0 ? (
                  <MadarSurface style={{ gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.opportunity.sectionTitle')}
                    </Text>
                    {pairOpportunities.map((pair, idx) => {
                      const anchor = String(pair.params?.anchor_name ?? '—');
                      const attached = String(pair.params?.attached_name ?? '—');
                      const rate =
                        pair.params?.current_rate != null
                          ? `${Number(pair.params.current_rate).toFixed(1)}%`
                          : undefined;
                      return (
                        <DenseRow
                          key={`pair-${idx}`}
                          primary={`${anchor} + ${attached}`}
                          secondary={
                            pair.params?.pair_count != null
                              ? `${pair.params.pair_count} / ${pair.params.anchor_baskets ?? '—'}`
                              : undefined
                          }
                          meta={rate}
                        />
                      );
                    })}
                  </MadarSurface>
                ) : null}
              </View>
            ) : null}

            {/* WORKSPACE 5: FOLLOW-UP & RECOMMENDATIONS */}
            {workspace === 'follow-up' ? (
              <View style={{ gap: spacing.md }}>
                <MadarSurface style={{ gap: spacing.sm }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                    {t('intelligence.owner.followUpTitle')}
                  </Text>
                  {attentionList.length === 0 ? (
                    <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
                      {t('intelligence.attention.stable.body')}
                    </Text>
                  ) : (
                    attentionList.map((obs, idx) => (
                      <DenseRow
                        key={`att-${obs.key}-${idx}`}
                        primary={t(`intelligence.attention.items.${obs.key}.title`, {
                          defaultValue: obs.key.replace(/_/g, ' '),
                        })}
                        secondary={t(`intelligence.attention.items.${obs.key}.body`, {
                          ...(obs.params as Record<string, unknown>),
                          defaultValue: obs.category || obs.classification || '',
                        })}
                        meta={
                          obs.evidence?.current != null ? String(obs.evidence.current) : undefined
                        }
                      />
                    ))
                  )}
                </MadarSurface>

                {recommendations.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.recommendations.title')}
                    </Text>
                    {recommendations.map((rec) => (
                      <RecommendationActionCard
                        key={rec.id}
                        item={rec}
                        canManage={canManageRecs}
                      />
                    ))}
                  </View>
                ) : null}

                {canViewTargets ? (
                  <MadarSurface>
                    <View
                      style={[
                        flexRow,
                        { justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                          {t('intelligence.targets.title')}
                        </Text>
                        <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                          {t('intelligence.targets.subtitle')}
                        </Text>
                      </View>
                      <AppButton
                        title={t('intelligence.targets.title')}
                        size="sm"
                        variant="primary"
                        onPress={() => navigation.navigate('IntelligenceTargets')}
                      />
                    </View>
                  </MadarSurface>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      {/* Multi-Branch Scope Refinement Dialog / Sheet */}
      <AppBottomSheet
        visible={branchSheetOpen}
        onClose={() => setBranchSheetOpen(false)}
        title={t('intelligence.scope.selectBranches')}
      >
        <View style={{ gap: spacing.sm }}>
          {accessibleBranches.map((branch) => {
            const checked = selectedIds.includes(branch.id);
            return (
              <Pressable
                key={branch.id}
                onPress={() => toggleBranchSelection(branch.id)}
                style={[
                  styles.branchRow,
                  {
                    borderColor: checked ? c.primary : c.borderSubtle,
                    backgroundColor: checked ? c.softPrimary : c.surface,
                  },
                ]}
              >
                <MaterialIcons
                  name={checked ? 'check-box' : 'check-box-outline-blank'}
                  size={20}
                  color={checked ? c.primary : c.textMuted}
                />
                <Text style={{ flex: 1, fontFamily: fonts.medium, color: c.text, ...textStart }}>
                  {branch.name}
                </Text>
              </Pressable>
            );
          })}
          <View style={[flexRow, { justifyContent: 'space-between', gap: spacing.sm, paddingTop: spacing.xs }]}>
            <AppButton
              title={t('intelligence.scope.useAll')}
              variant="ghost"
              size="sm"
              onPress={() => setSelectedIds([])}
            />
            <AppButton
              title={t('common.done', { defaultValue: 'تم' })}
              variant="primary"
              size="sm"
              onPress={() => setBranchSheetOpen(false)}
            />
          </View>
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  branchRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
});
