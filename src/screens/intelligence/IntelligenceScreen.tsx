import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet, AppScreen, ModuleHeader } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppChip,
  AppDateRangePicker,
  AppIcon,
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
import { DenseRow, FinancialValue, MadarSurface, MetricBlock } from '@/components/madar';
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
import { calendarDateText, dateText, moneyNumberText, normalizeCurrencyLabel } from '@/utils/format';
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

const DATA_HEALTH_STATE_AR: Record<string, string> = {
  READY: 'جاهزة',
  HEALTHY: 'سليمة',
  PARTIAL: 'جزئية',
  NEEDS_DATA: 'تحتاج بيانات',
  DATA_UNAVAILABLE: 'غير متاحة',
  UNKNOWN: 'غير محددة',
};

const DATA_HEALTH_CATEGORY_AR: Record<string, string> = {
  sales_data: 'بيانات المبيعات',
  historical_comparisons: 'المقارنات التاريخية',
  product_cost_coverage: 'تغطية تكلفة المنتجات',
  channel_coverage: 'تغطية قنوات البيع',
  inventory_coverage: 'تغطية المخزون',
  register_reconciliation: 'مطابقة الأدراج النقدية',
};

import { resolveReportKpiBasis } from '@/screens/reports/ReportSummaryCards';

function formatInlineMoneyText(value: unknown, currency?: string): string {
  return `\u2066${moneyNumberText(value)}\u2069 ${normalizeCurrencyLabel(currency)}`;
}

function formatEvidenceMetric(val: unknown): string {
  if (val == null || val === '') return '—';
  if (typeof val === 'number' && Number.isFinite(val)) {
    const abs = Math.abs(val).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return `\u2066${val < 0 ? '-' : ''}${abs}\u2069`;
  }
  const str = String(val).trim();
  if (/^-?\d+(?:\.\d+)?%?$/.test(str)) {
    return `\u2066${str}\u2069`;
  }
  return str;
}

function formatSignedPct(pct?: number | null): string | null {
  if (pct == null || !Number.isFinite(pct)) return null;
  const sign = pct > 0 ? '+' : pct < 0 ? '-' : '';
  return `\u2066${sign}${Math.abs(pct).toFixed(1)}%\u2069`;
}

function fixInlineSignedNumbers(str: string): string {
  return str.replace(/(^|\s)(-[\d,]+(?:\.\d+)?%?)/g, '$1\u200E$2');
}

function resolveAttentionCopy(
  obs: IntelligenceInsight,
  t: (key: string, opts?: Record<string, unknown>) => string,
): { title: string; body: string; ctaLabel: string; ctaKind: 'refunds' | 'discounts' | 'reconciliation' | 'channels' | 'sales' } {
  const rawParams = (obs.params ?? {}) as Record<string, unknown>;
  const rawRegister = rawParams.register_label ?? rawParams.register;
  const registerLabel = rawRegister != null ? `\u2066${String(rawRegister)}\u2069\u200F` : undefined;
  const safeParams: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawParams)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      safeParams[k] = `\u2066${v}\u2069\u200F`;
    } else if (typeof v === 'string' && /^-?[\d,]+(?:\.\d+)?%?$/.test(v.trim())) {
      safeParams[k] = `\u2066${v.trim()}\u2069\u200F`;
    } else if (typeof v === 'string') {
      safeParams[k] = v.replace(/(-?[\d,]+(?:\.\d+)?%?)/g, '\u2066$1\u2069\u200F');
    } else {
      safeParams[k] = v;
    }
  }
  const params: Record<string, unknown> = {
    ...safeParams,
    ...(registerLabel != null ? { register: registerLabel, register_label: registerLabel } : {}),
  };
  const keyLower = String(obs.key ?? '').toLowerCase();
  if (keyLower === 'channel_decline') {
    const mode = String(params.service_mode ?? 'DINE_IN').toUpperCase();
    const title = t(`intelligence.attention.channel_decline.${mode}.title`, {
      defaultValue: t('intelligence.attention.generic.title', { defaultValue: 'تراجع في قناة البيع يحتاج مراجعة' }),
    });
    const body = t(`intelligence.attention.channel_decline.${mode}.body`, {
      ...params,
      defaultValue: t(`intelligence.attention.channel_decline.${mode}.bodyPartial`, {
        ...params,
        defaultValue: '',
      }),
    });
    return {
      title,
      body,
      ctaLabel: t('intelligence.attention.cta.details', { defaultValue: 'عرض القنوات' }),
      ctaKind: 'channels',
    };
  }
  if (keyLower === 'refund_high' || keyLower === 'refund_rate_high') {
    const hasRates = params.baseline_rate != null && params.current_rate != null;
    const title = t('intelligence.attention.refund_high.title', {
      defaultValue: 'ارتفاع في قيمة المرتجعات',
    });
    const body = hasRates
      ? t('intelligence.attention.refund_high.bodyRate', { ...params, defaultValue: '' })
      : t('intelligence.attention.refund_high.bodyAmount', { ...params, defaultValue: '' });
    return {
      title,
      body,
      ctaLabel: t('intelligence.attention.cta.refunds', { defaultValue: 'مراجعة المرتجعات' }),
      ctaKind: 'refunds',
    };
  }
  if (keyLower === 'discount_high' || keyLower === 'discount_rate_high') {
    const title = t('intelligence.attention.discount_high.title', {
      defaultValue: 'الخصومات أعلى من المعتاد',
    });
    const body = t('intelligence.attention.discount_high.body', {
      ...params,
      defaultValue: '',
    });
    return {
      title,
      body,
      ctaLabel: t('intelligence.attention.cta.discounts', { defaultValue: 'مراجعة الفواتير' }),
      ctaKind: 'discounts',
    };
  }
  if (keyLower === 'cash_variance') {
    const title = t('intelligence.attention.cash_variance.title', {
      defaultValue: 'فرق نقدي يحتاج مراجعة',
    });
    const body = registerLabel
      ? t('intelligence.attention.cash_variance.body', { ...params, defaultValue: '' })
      : t('intelligence.attention.cash_variance.bodyNoRegister', { ...params, defaultValue: '' });
    return {
      title,
      body: fixInlineSignedNumbers(body),
      ctaLabel: t('intelligence.attention.cta.reconciliation', { defaultValue: 'عرض التسويات' }),
      ctaKind: 'reconciliation',
    };
  }
  if (keyLower === 'pace_behind') {
    const title = t('intelligence.attention.pace_behind.title', {
      defaultValue: 'وتيرة المبيعات اليوم أقل من المعتاد',
    });
    const body = t('intelligence.attention.pace_behind.body', {
      ...params,
      defaultValue: t('intelligence.attention.pace_behind.bodyPartial', { ...params, defaultValue: '' }),
    });
    return {
      title,
      body,
      ctaLabel: t('intelligence.attention.cta.details', { defaultValue: 'تحليل المبيعات' }),
      ctaKind: 'sales',
    };
  }
  return {
    title: t(`intelligence.attention.${keyLower}.title`, {
      defaultValue: t(`intelligence.attention.${obs.key}.title`, {
        defaultValue: t('intelligence.attention.generic.title', { defaultValue: 'مؤشر يحتاج مراجعة' }),
      }),
    }),
    body: fixInlineSignedNumbers(
      t(`intelligence.attention.${keyLower}.body`, {
        ...params,
        defaultValue: t(`intelligence.attention.${obs.key}.body`, {
          ...params,
          defaultValue: t('intelligence.attention.generic.body', { defaultValue: 'يوجد مؤشر تشغيلي يستحق المراجعة.' }),
        }),
      }),
    ),
    ctaLabel: t('intelligence.attention.cta.details', { defaultValue: 'عرض التفاصيل' }),
    ctaKind: 'sales',
  };
}

function RecommendationActionCard({
  item,
  canManage,
}: {
  item: IntelligenceRecommendation;
  canManage: boolean;
}) {
  const c = useColors();
  const { t, i18n } = useTranslation();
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
            <AppIcon name="lightbulb-outline" size={18} color={c.primary} />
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
          <Text numeric translate={false} style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text }}>
            {`\u2066${Number(item.evidence?.current_rate ?? 0).toFixed(1)}%\u2069`}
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
          <Text numeric translate={false} style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.primary }}>
            {`\u2066${Number(item.evidence?.benchmark_rate ?? 0).toFixed(1)}%\u2069`}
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
                  date: entry.created_at ? dateText(entry.created_at) : '—',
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
  const { t, i18n } = useTranslation();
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
  const [selectedAttention, setSelectedAttention] = useState<IntelligenceInsight | null>(null);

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
  const menuPerformance = data?.sections?.product_movement?.payload?.menu_performance;
  const topSelling =
    (menuPerformance?.top_selling?.length ? menuPerformance.top_selling : null) ??
    data?.sections?.product_movement?.payload?.top_selling ??
    [];
  const risingProducts =
    (menuPerformance?.rising?.length ? menuPerformance.rising : null) ??
    data?.sections?.product_movement?.payload?.rising ??
    [];
  const decliningProducts =
    (menuPerformance?.declining?.length ? menuPerformance.declining : null) ??
    data?.sections?.product_movement?.payload?.declining ??
    [];
  const categoryMovementMerged = [
    ...(menuPerformance?.category_movement?.rising ?? []),
    ...(menuPerformance?.category_movement?.declining ?? []),
  ];
  const categoryMovements =
    (categoryMovementMerged.length ? categoryMovementMerged : null) ??
    menuPerformance?.categories ??
    data?.sections?.product_movement?.payload?.categories ??
    [];
  const comparativeFindings =
    data?.sections?.comparative_findings?.payload?.items ?? data?.comparative_findings ?? [];
  const orderValueBuckets = data?.sections?.order_value_intelligence?.payload?.buckets ?? [];
  const refundsDiscountsPayload = data?.sections?.refunds_discounts?.payload ?? null;
  const pairOpportunities = data?.sections?.basket_opportunity?.payload?.items ?? [];
  const hourlyActivity = data?.sections?.hourly_order_activity?.payload?.hours ?? [];
  const peakHourInfo = data?.sections?.hourly_order_activity?.payload?.peak_hour ?? null;
  const dataHealthState = data?.sections?.data_health?.state ?? null;
  const dataHealthPayload = data?.sections?.data_health?.payload ?? null;
  const dataHealthCategories = Array.isArray(dataHealthPayload?.categories) ? dataHealthPayload.categories : [];
  const financialUnavailable = data?.sections?.financial_core?.state === 'DATA_UNAVAILABLE';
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
        eyebrow={t('intelligence.title', { defaultValue: 'رؤى مدار' })}
        title={t('intelligence.owner.title')}
        subtitle={`\u2068${scopeLabel}\u2069\u200F${data?.period?.from && data?.period?.to ? ` · \u200F${calendarDateText(data.period.from)} → ${calendarDateText(data.period.to)}` : ''}`}
        onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
        onRefresh={() => void loadOverview()}
        refreshing={loading}
        actions={
          canViewTargets ? (
            <AppButton
              title={t('intelligence.targets.title')}
              leftIcon="track-changes"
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
              <AppIcon name="domain" size={17} color={c.primary} />
              <Text style={{ fontSize: typography.caption, color: c.textMuted }}>
                {t('intelligence.scope.selectBranches')}:
              </Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
                {`\u2068${scopeLabel}\u2069`}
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
              leftIcon="date-range"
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
                label={`${calendarDateText(currentRange.from)} → ${calendarDateText(currentRange.to)}`}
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
                    backgroundColor: c.surfaceSignature,
                    padding: spacing.lg,
                    gap: spacing.md,
                    borderWidth: 1,
                    borderColor: c.surfaceSignatureBorder,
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
                        {`${period === 'CUSTOM' ? `${calendarDateText(currentRange.from)} → ${calendarDateText(currentRange.to)}` : t(`intelligence.period.${period}`)} · \u2068${scopeLabel}\u2069`}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      flexRow,
                      { alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
                    ]}
                  >
                    <FinancialValue
                      amount={netSalesVal}
                      currency="ج.م"
                      level="hero"
                      inverse
                      align="start"
                    />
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
                    <View style={{ flex: 1, minWidth: 140, gap: 2 }}>
                      <Text style={{ fontSize: typography.caption, color: c.sidebarTextMuted, ...textStart }}>
                        {t('intelligence.hero.orders')}
                      </Text>
                      <Text
                        numeric
                        translate={false}
                        style={{
                          fontFamily: fonts.bold,
                          fontSize: typography.h3,
                          color: c.onPrimary,
                          ...textStart,
                        }}
                      >
                        {ordersVal != null ? `\u2066${ordersVal}\u2069` : '—'}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 140, gap: 2 }}>
                      <Text style={{ fontSize: typography.caption, color: c.sidebarTextMuted, ...textStart }}>
                        {t('intelligence.hero.averageTicket')}
                      </Text>
                      <FinancialValue
                        amount={avgTicketVal}
                        currency="ج.م"
                        level="large"
                        inverse
                        align="start"
                      />
                    </View>
                  </View>
                  {period === 'TODAY' ||
                  drivers?.reason === 'today_equivalent_cutoff_not_certified' ||
                  drivers?.reason === 'partial_current_period_cutoff_not_certified' ? (
                    <View style={[flexRow, { justifyContent: 'flex-end' }]}>
                      <Pressable
                        onPress={() => selectPreset('YESTERDAY')}
                        accessibilityRole="button"
                        style={({ pressed }) => ({
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.xs + 2,
                          borderRadius: radius.control,
                          backgroundColor: pressed ? c.sidebarBorder : c.sidebarAccent,
                          borderWidth: 1,
                          borderColor: c.sidebarBorder,
                        })}
                      >
                        <Text
                          style={{
                            fontSize: typography.caption,
                            fontFamily: fonts.bold,
                            color: c.sidebarForeground,
                          }}
                        >
                          {t('intelligence.hero.viewLastCompleted', {
                            defaultValue: i18n.language?.startsWith('fr')
                              ? 'Voir la dernière période terminée (Hier)'
                              : i18n.language?.startsWith('en')
                                ? 'View last completed period (Yesterday)'
                                : 'عرض آخر فترة مكتملة (أمس)',
                          })}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>

                {financialUnavailable ? (
                  <MadarSurface>
                    <Text style={{ fontSize: typography.small, color: c.warning, ...textStart }}>
                      {t('intelligence.error.dataUnavailable', {
                        defaultValue: 'بيانات المبيعات المعتمدة غير متاحة بالكامل لهذه الفترة؛ قد تظهر بعض المؤشرات غير مكتملة.',
                      })}
                    </Text>
                  </MadarSurface>
                ) : null}

                {/* Executive Brief & Comparative Findings */}
                {drivers?.sales ? (
                  <MadarSurface style={{ gap: spacing.xs }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.executiveBrief.title', { defaultValue: 'الملخص التنفيذي والمقارنة المعتمدة' })}
                    </Text>
                    <View style={[flexRow, { gap: spacing.sm, flexWrap: 'wrap' }]}>
                      <AppBadge
                        label={`${t('intelligence.hero.netSales')}: ${formatSignedPct(drivers.sales.net_sales?.percentage_change) ?? '—'}`}
                        tone={(drivers.sales.net_sales?.percentage_change ?? 0) >= 0 ? 'success' : 'danger'}
                      />
                      {drivers.orders?.percentage_change != null ? (
                        <AppBadge
                          label={`${t('intelligence.hero.orders')}: ${formatSignedPct(drivers.orders.percentage_change) ?? '—'}`}
                          tone={drivers.orders.percentage_change >= 0 ? 'success' : 'warning'}
                        />
                      ) : null}
                      {drivers.average_ticket?.percentage_change != null ? (
                        <AppBadge
                          label={`${t('intelligence.hero.averageTicket')}: ${formatSignedPct(drivers.average_ticket.percentage_change) ?? '—'}`}
                          tone={drivers.average_ticket.percentage_change >= 0 ? 'info' : 'warning'}
                        />
                      ) : null}
                    </View>
                    {drivers.comparison_periods?.previous_from && drivers.comparison_periods?.previous_to ? (
                      <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                        {`${t('reports.common.comparison.compareRangeLabel', { defaultValue: 'فترة المقارنة' })}: ${calendarDateText(drivers.comparison_periods.previous_from)} → ${calendarDateText(drivers.comparison_periods.previous_to)}`}
                      </Text>
                    ) : null}
                    {comparativeFindings.length > 0 ? (
                      <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                        {comparativeFindings.slice(0, 5).map((finding, idx) => {
                          const titleText =
                            finding.title ??
                            finding.label ??
                            t(`intelligence.findings.${String(finding.key ?? '').toLowerCase()}`, {
                              ...(finding.params ?? {}),
                              defaultValue: String(finding.key ?? `#${idx + 1}`),
                            });
                          const pctLabel = formatSignedPct(finding.percent_delta);
                          return (
                            <DenseRow
                              key={`cf-${finding.id ?? finding.key ?? idx}`}
                              primary={titleText}
                              secondary={
                                finding.share_pct != null
                                  ? `${t('reports.metrics.share', { defaultValue: 'الحصة' })}: \u2066${Number(finding.share_pct).toFixed(1)}%\u2069`
                                  : undefined
                              }
                              status={
                                pctLabel ? (
                                  <AppBadge
                                    label={pctLabel}
                                    tone={(finding.percent_delta ?? 0) >= 0 ? 'success' : 'danger'}
                                  />
                                ) : undefined
                              }
                              trailing={
                                finding.impact != null ? (
                                  <FinancialValue
                                    amount={finding.impact}
                                    currency="ج.م"
                                    level="inline"
                                    showSign
                                  />
                                ) : undefined
                              }
                            />
                          );
                        })}
                      </View>
                    ) : null}
                  </MadarSurface>
                ) : null}

                {/* Sales & Orders Pace (when TODAY) & Financial Ledger */}
                <View
                  style={[
                    isWide ? flexRow : { flexDirection: 'column' },
                    { gap: spacing.md, alignItems: 'stretch' },
                  ]}
                >
                  {period === 'TODAY' && (paceMetrics?.SALES_PACE || paceMetrics?.ORDERS_PACE) ? (
                    <MadarSurface style={{ flex: 1, gap: spacing.sm }}>
                      <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                        <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text }}>
                          {t('intelligence.pace.title', { defaultValue: 'وتيرة اليوم مقابل المعتاد' })}
                        </Text>
                        {paceMetrics?.SALES_PACE?.classification ? (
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
                      {paceMetrics?.SALES_PACE ? (
                        <View style={[flexRow, { gap: spacing.md, flexWrap: 'wrap' }]}>
                          <MetricBlock
                            label={t('intelligence.targets.actual', { defaultValue: 'مبيعات فعلية' })}
                            value={
                              paceMetrics.SALES_PACE.actual != null
                                ? Number(paceMetrics.SALES_PACE.actual)
                                : '—'
                            }
                            currency={paceMetrics.SALES_PACE.actual != null ? 'ج.م' : undefined}
                            level="C"
                            style={{ flex: 1, minWidth: 156 }}
                          />
                          <MetricBlock
                            label={t('intelligence.targets.usual', { defaultValue: 'المتوقع من أيام مشابهة حديثة' })}
                            value={
                              paceMetrics.SALES_PACE.expected != null
                                ? Number(paceMetrics.SALES_PACE.expected)
                                : '—'
                            }
                            currency={paceMetrics.SALES_PACE.expected != null ? 'ج.م' : undefined}
                            level="C"
                            style={{ flex: 1, minWidth: 156 }}
                          />
                        </View>
                      ) : null}
                      {paceMetrics?.ORDERS_PACE ? (
                        <View style={[flexRow, { gap: spacing.md, flexWrap: 'wrap' }]}>
                          <MetricBlock
                            label={t('intelligence.pace.ordersActual', {
                              defaultValue: i18n.language?.startsWith('fr')
                                ? 'Commandes réelles'
                                : i18n.language?.startsWith('en')
                                  ? 'Actual orders'
                                  : 'طلبات فعلية',
                            })}
                            value={
                              paceMetrics.ORDERS_PACE.actual != null
                                ? `\u2066${paceMetrics.ORDERS_PACE.actual}\u2069`
                                : '—'
                            }
                            level="C"
                            style={{ flex: 1, minWidth: 156 }}
                          />
                          <MetricBlock
                            label={t('intelligence.pace.ordersUsual', { defaultValue: 'طلبات معتادة' })}
                            value={
                              paceMetrics.ORDERS_PACE.expected != null
                                ? `\u2066${Math.round(paceMetrics.ORDERS_PACE.expected)}\u2069`
                                : '—'
                            }
                            level="C"
                            style={{ flex: 1, minWidth: 156 }}
                          />
                        </View>
                      ) : null}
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
                        <FinancialValue amount={grossSalesVal} currency="ج.م" level="inline" />
                      }
                    />
                    <DenseRow
                      primary={t('intelligence.financialContext.refundAmount')}
                      secondary={t('intelligence.financialContext.refundNote')}
                      trailing={
                        <FinancialValue amount={refundsVal} currency="ج.م" level="inline" />
                      }
                    />
                    <DenseRow
                      primary={t('intelligence.financialContext.discountAmount')}
                      secondary={t('intelligence.financialContext.discountNote')}
                      showDivider={false}
                      trailing={
                        <FinancialValue amount={discountsVal} currency="ج.م" level="inline" />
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
                      <AppBadge
                        label={t('intelligence.attention.stableBadge', { defaultValue: 'مستقر' })}
                        tone="success"
                      />
                    )}
                  </View>

                  {attentionList.length > 0 ? (
                    attentionList.slice(0, 4).map((obs, idx) => {
                      const copy = resolveAttentionCopy(obs, t);
                      return (
                        <DenseRow
                          key={`${obs.key}-${idx}`}
                          primary={copy.title}
                          secondary={copy.body || t('intelligence.owner.shortNav.actions')}
                          meta={
                            obs.evidence?.current != null ? formatEvidenceMetric(obs.evidence.current) : undefined
                          }
                          showDivider={idx < Math.min(4, attentionList.length) - 1}
                          onPress={() => setSelectedAttention(obs)}
                        />
                      );
                    })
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
                    <View style={{ gap: spacing.sm }}>
                      {trendDays.slice(-14).map((day) => {
                        const val = typeof day.net_sales === 'number' ? Math.max(0, day.net_sales) : 0;
                        const pct = Math.min(100, Math.round((val / maxTrendSales) * 100));
                        return (
                          <View
                            key={day.date}
                            style={[flexRow, { alignItems: 'center', gap: spacing.sm }]}
                          >
                            <Text
                              style={{
                                width: 108,
                                fontSize: typography.caption,
                                fontFamily: fonts.medium,
                                color: c.textMuted,
                                ...textStart,
                              }}
                              numberOfLines={1}
                            >
                              {calendarDateText(day.date)}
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
                            <View style={{ minWidth: 106, alignItems: 'flex-end' }}>
                              <FinancialValue amount={day.net_sales} currency="ج.م" level="inline" />
                            </View>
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
                    <MetricBlock
                      label={t('intelligence.hero.netSales')}
                      value={netSalesVal != null ? netSalesVal : '—'}
                      currency={netSalesVal != null ? 'ج.م' : undefined}
                      level="C"
                      tone="positive"
                      style={{ flexBasis: resolveReportKpiBasis(4, width), flexGrow: 1, minWidth: 150 }}
                    />
                    <MetricBlock
                      label={t('intelligence.financialContext.grossSales')}
                      value={grossSalesVal != null ? grossSalesVal : '—'}
                      currency={grossSalesVal != null ? 'ج.م' : undefined}
                      level="C"
                      style={{ flexBasis: resolveReportKpiBasis(4, width), flexGrow: 1, minWidth: 150 }}
                    />
                    <MetricBlock
                      label={t('intelligence.hero.orders')}
                      value={ordersVal != null ? `\u2066${ordersVal}\u2069` : '—'}
                      level="C"
                      tone="info"
                      style={{ flexBasis: resolveReportKpiBasis(4, width), flexGrow: 1, minWidth: 150 }}
                    />
                    <MetricBlock
                      label={t('intelligence.hero.averageTicket')}
                      value={avgTicketVal != null ? avgTicketVal : '—'}
                      currency={avgTicketVal != null ? 'ج.م' : undefined}
                      level="C"
                      style={{ flexBasis: resolveReportKpiBasis(4, width), flexGrow: 1, minWidth: 150 }}
                    />
                  </View>
                </MadarSurface>

                {drivers?.gross_sales_drivers &&
                (!drivers.gross_sales_drivers.reconciliation?.state ||
                  drivers.gross_sales_drivers.reconciliation.state === 'MATCHED') ? (
                  <MadarSurface style={{ gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.salesChange.grossDrivers')}
                    </Text>
                    <DenseRow
                      primary={t('intelligence.salesChange.volumeEffect')}
                      trailing={
                        <FinancialValue
                          amount={drivers.gross_sales_drivers.order_volume_effect}
                          currency="ج.م"
                          level="inline"
                          showSign
                        />
                      }
                    />
                    <DenseRow
                      primary={t('intelligence.salesChange.ticketEffect')}
                      trailing={
                        <FinancialValue
                          amount={drivers.gross_sales_drivers.average_ticket_effect}
                          currency="ج.م"
                          level="inline"
                          showSign
                        />
                      }
                    />
                    <DenseRow
                      primary={t('intelligence.salesChange.reconciledGrossChange')}
                      showDivider={false}
                      trailing={
                        <FinancialValue
                          amount={drivers.gross_sales_drivers.gross_sales_change}
                          currency="ج.م"
                          level="inline"
                          showSign
                        />
                      }
                    />
                  </MadarSurface>
                ) : null}

                {Array.isArray(drivers?.service_mode_contributions) && drivers!.service_mode_contributions!.length > 0 ? (
                  <MadarSurface style={{ gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.salesChange.channelContributions', { defaultValue: 'مساهمة أنماط الخدمة في تغيّر المبيعات' })}
                    </Text>
                    {drivers!.service_mode_contributions!.map((item) => (
                      <DenseRow
                        key={item.service_mode}
                        primary={t(`intelligence.orderValue.mode.${item.service_mode}`, { defaultValue: item.service_mode })}
                        secondary={
                          item.contribution_pct != null
                            ? `\u2066${Number(item.contribution_pct).toFixed(1)}%\u2069`
                            : undefined
                        }
                        trailing={
                          <FinancialValue
                            amount={item.change}
                            currency="ج.م"
                            level="inline"
                            showSign
                          />
                        }
                      />
                    ))}
                  </MadarSurface>
                ) : null}

                {orderValueBuckets.length > 0 ? (
                  <MadarSurface style={{ gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.orderValue.title', { defaultValue: 'توزيع شرائح قيمة الفاتورة' })}
                    </Text>
                    {orderValueBuckets.map((b, idx) => (
                      <DenseRow
                        key={`ov-${b.bucket ?? b.label ?? idx}`}
                        primary={String(b.label ?? b.bucket ?? `#${idx + 1}`)}
                        secondary={
                          b.orders != null
                            ? `\u2066${b.orders}\u2069 ${t('intelligence.hero.orders')}${b.share_pct != null ? ` · \u2066${Number(b.share_pct).toFixed(1)}%\u2069` : ''}`
                            : undefined
                        }
                        trailing={
                          <FinancialValue amount={b.net_sales} currency="ج.م" level="inline" />
                        }
                      />
                    ))}
                  </MadarSurface>
                ) : null}

                {refundsDiscountsPayload &&
                (refundsDiscountsPayload.refund_rate_pct != null ||
                  refundsDiscountsPayload.discount_rate_pct != null ||
                  (refundsDiscountsPayload.by_branch?.length ?? 0) > 0) ? (
                  <MadarSurface style={{ gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.refundsDiscounts.title', { defaultValue: 'تحليل المرتجعات والخصومات' })}
                    </Text>
                    <View style={[flexRow, { gap: spacing.sm, flexWrap: 'wrap' }]}>
                      {refundsDiscountsPayload.refund_rate_pct != null ? (
                        <MetricBlock
                          label={t('reports.refunds.refundRate', { defaultValue: 'معدل المرتجعات' })}
                          value={`\u2066${Number(refundsDiscountsPayload.refund_rate_pct).toFixed(1)}%\u2069`}
                          level="C"
                          style={{ flex: 1, minWidth: 140 }}
                        />
                      ) : null}
                      {refundsDiscountsPayload.discount_rate_pct != null ? (
                        <MetricBlock
                          label={t('intelligence.refundsDiscounts.discountRate', { defaultValue: 'معدل الخصومات' })}
                          value={`\u2066${Number(refundsDiscountsPayload.discount_rate_pct).toFixed(1)}%\u2069`}
                          level="C"
                          style={{ flex: 1, minWidth: 140 }}
                        />
                      ) : null}
                    </View>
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
                    [...trendDays].reverse().map((day, idx) => (
                      <DenseRow
                        key={day.date}
                        primary={calendarDateText(day.date)}
                        secondary={
                          day.orders != null
                            ? `\u2066${day.orders}\u2069 ${t('intelligence.hero.orders')}`
                            : undefined
                        }
                        showDivider={idx < trendDays.length - 1}
                        trailing={
                          <FinancialValue
                            amount={day.net_sales ?? (day.orders === 0 ? 0 : null)}
                            currency="ج.م"
                            level="inline"
                          />
                        }
                      />
                    ))
                  )}
                </MadarSurface>

                {/* Hourly Order Activity & Demand Peaks */}
                {hourlyActivity.length > 0 ? (
                  <MadarSurface style={{ gap: spacing.sm }}>
                    <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs }]}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                        {t('intelligence.hourlyActivity.title', { defaultValue: 'النشاط بالساعة وذروة الطلب' })}
                      </Text>
                      {peakHourInfo ? (
                        <AppBadge
                          label={`${t('intelligence.hourlyActivity.peak', { defaultValue: 'ذروة الطلب' })}: \u2066${String(peakHourInfo.hour).padStart(2, '0')}:00\u2069 (\u2066${peakHourInfo.orders}\u2069)`}
                          tone="info"
                        />
                      ) : null}
                    </View>
                    {hourlyActivity
                      .filter((h) => h.orders > 0 || (h.net_sales ?? 0) > 0)
                      .map((h, idx, arr) => (
                        <DenseRow
                          key={`hr-${h.hour}`}
                          primary={`\u2066${String(h.hour).padStart(2, '0')}:00\u2069`}
                          secondary={`\u2066${h.orders}\u2069 ${t('intelligence.hero.orders')}`}
                          showDivider={idx < arr.length - 1}
                          trailing={
                            <FinancialValue amount={h.net_sales} currency="ج.م" level="inline" />
                          }
                        />
                      ))}
                  </MadarSurface>
                ) : null}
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
                      {`\u2068${scopeLabel}\u2069`}
                    </Text>
                  ) : (
                    branchRows.map((b, idx) => {
                      const pct = formatSignedPct(b.percent_delta);
                      return (
                        <DenseRow
                          key={b.branch_id}
                          primary={`\u2068${b.name}\u2069`}
                          secondary={
                            b.orders != null
                              ? `\u2066${b.orders}\u2069 ${t('intelligence.hero.orders')}${b.average_ticket != null ? ` · ${formatInlineMoneyText(b.average_ticket)}` : ''}`
                              : undefined
                          }
                          showDivider={idx < branchRows.length - 1}
                          leading={
                            <View
                              style={{
                                width: 34,
                                height: 34,
                                borderRadius: radius.button,
                                backgroundColor: c.selectedSurface,
                                borderWidth: 1,
                                borderColor: c.softPrimaryBorder,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <AppIcon name="store" size={17} color={c.accent} weight="duotone" />
                            </View>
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
                            <FinancialValue amount={b.net_sales} currency="ج.م" level="inline" />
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
                    channelModes.map((mode, idx) => {
                      const sales = mode.metrics?.CHANNEL_SALES?.value;
                      const orders = mode.metrics?.CHANNEL_ORDERS?.value;
                      const avgTicket = mode.metrics?.CHANNEL_AVERAGE_TICKET?.value;
                      const share = mode.metrics?.CHANNEL_SHARE?.value;
                      const pctDelta = formatSignedPct(mode.metrics?.CHANNEL_SALES?.comparison?.percent_delta);
                      const modeIcon =
                        mode.service_mode === 'DINE_IN'
                          ? 'restaurant'
                          : mode.service_mode === 'DELIVERY'
                            ? 'delivery-dining'
                            : 'shopping-bag';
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
                              ? `\u2066${orders}\u2069 ${t('intelligence.hero.orders')}${share != null ? ` · \u2066${Number(share).toFixed(1)}%\u2069` : ''}${avgTicket != null ? ` · ${formatInlineMoneyText(avgTicket)}` : ''}`
                              : undefined
                          }
                          showDivider={idx < channelModes.length - 1}
                          leading={
                            <View
                              style={{
                                width: 34,
                                height: 34,
                                borderRadius: radius.button,
                                backgroundColor: c.surfaceMuted,
                                borderWidth: 1,
                                borderColor: c.borderSubtle,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <AppIcon name={modeIcon} size={17} color={c.accent} weight="duotone" />
                            </View>
                          }
                          status={
                            pctDelta ? (
                              <AppBadge
                                label={pctDelta}
                                tone={(mode.metrics?.CHANNEL_SALES?.comparison?.percent_delta ?? 0) >= 0 ? 'success' : 'danger'}
                              />
                            ) : undefined
                          }
                          trailing={
                            <FinancialValue amount={sales} currency="ج.م" level="inline" />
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
                    topSelling.map((p, idx) => {
                      const qty = p.quantity ?? p.current_quantity;
                      const pct = formatSignedPct(p.percent_delta ?? p.quantity_change_percent);
                      const secondaryParts: string[] = [];
                      if (qty != null) secondaryParts.push(`\u2066${Number(qty).toLocaleString('en-US', { maximumFractionDigits: 2 })}\u2069 ${t('intelligence.menuPerformance.units', { defaultValue: 'وحدة' })}`);
                      if (p.orders_containing != null) secondaryParts.push(`\u2066${p.orders_containing}\u2069 ${t('intelligence.hero.orders')}`);
                      return (
                        <DenseRow
                          key={`top-${p.product_id ?? idx}-${idx}`}
                          primary={p.name || `\u2066#${p.product_id ?? idx + 1}\u2069`}
                          secondary={secondaryParts.length ? secondaryParts.join(' · ') : undefined}
                          showDivider={idx < topSelling.length - 1}
                          leading={
                            <View
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: radius.button,
                                backgroundColor: idx < 3 ? c.selectedSurface : c.surfaceMuted,
                                borderWidth: 1,
                                borderColor: idx < 3 ? c.softPrimaryBorder : c.borderSubtle,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Text
                                numeric
                                translate={false}
                                style={{
                                  fontFamily: fonts.bold,
                                  fontSize: typography.caption,
                                  color: idx < 3 ? c.accent : c.textMuted,
                                }}
                              >
                                {`\u2066#${idx + 1}\u2069`}
                              </Text>
                            </View>
                          }
                          status={
                            pct ? (
                              <AppBadge
                                label={pct}
                                tone={((p.percent_delta ?? p.quantity_change_percent ?? 0) >= 0) ? 'success' : 'danger'}
                              />
                            ) : undefined
                          }
                          trailing={
                            p.net_sales != null ? (
                              <FinancialValue amount={p.net_sales} currency="ج.م" level="inline" />
                            ) : (
                              <Text numeric translate={false} style={{ fontFamily: fonts.bold, color: c.text }}>
                                {qty != null
                                  ? `\u2066${Number(qty).toLocaleString('en-US', { maximumFractionDigits: 2 })}×\u2069`
                                  : '—'}
                              </Text>
                            )
                          }
                        />
                      );
                    })
                  )}
                </MadarSurface>

                {categoryMovements.length > 0 ? (
                  <MadarSurface style={{ gap: spacing.sm }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {t('intelligence.product.categoryMovement', { defaultValue: 'حركة التصنيفات' })}
                    </Text>
                    {categoryMovements.map((cat, idx) => {
                      const rawPct = cat.quantity_change_percent ?? cat.percent_delta;
                      const pct = formatSignedPct(rawPct);
                      const qty = cat.current_quantity ?? cat.quantity;
                      return (
                        <DenseRow
                          key={`cat-mov-${cat.category_id ?? idx}-${idx}`}
                          primary={cat.category_name || cat.name || `\u2066#${idx + 1}\u2069`}
                          secondary={
                            qty != null
                              ? `\u2066${Number(qty).toLocaleString('en-US', { maximumFractionDigits: 2 })}\u2069 ${t('intelligence.menuPerformance.units', { defaultValue: 'وحدة' })}`
                              : undefined
                          }
                          showDivider={idx < categoryMovements.length - 1}
                          leading={
                            <View
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: radius.button,
                                backgroundColor: c.surfaceMuted,
                                borderWidth: 1,
                                borderColor: c.borderSubtle,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <AppIcon name="category" size={16} color={c.accent} weight="duotone" />
                            </View>
                          }
                          status={
                            pct ? (
                              <AppBadge
                                label={pct}
                                tone={(rawPct ?? 0) >= 0 ? 'success' : 'danger'}
                              />
                            ) : undefined
                          }
                          trailing={
                            cat.net_sales != null ? (
                              <FinancialValue amount={cat.net_sales} currency="ج.م" level="inline" />
                            ) : (
                              <Text numeric translate={false} style={{ fontFamily: fonts.bold, color: c.text }}>
                                {qty != null
                                  ? `\u2066${Number(qty).toLocaleString('en-US', { maximumFractionDigits: 2 })}×\u2069`
                                  : '—'}
                              </Text>
                            )
                          }
                        />
                      );
                    })}
                  </MadarSurface>
                ) : null}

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
                        risingProducts.map((p, idx) => {
                          const qty = p.current_quantity ?? p.quantity;
                          const pct = formatSignedPct(p.quantity_change_percent ?? p.percent_delta);
                          return (
                            <DenseRow
                              key={`rise-${p.product_id ?? idx}-${idx}`}
                              primary={p.name || `\u2066#${idx + 1}\u2069`}
                              secondary={
                                p.orders_containing != null
                                  ? `\u2066${p.orders_containing}\u2069 ${t('intelligence.hero.orders')}`
                                  : undefined
                              }
                              showDivider={idx < risingProducts.length - 1}
                              leading={
                                <View
                                  style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: radius.button,
                                    backgroundColor: c.softSuccess,
                                    borderWidth: 1,
                                    borderColor: c.softSuccessBorder,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <AppIcon name="trending-up" size={16} color={c.success} weight="bold" />
                                </View>
                              }
                              status={pct ? <AppBadge label={pct} tone="success" /> : undefined}
                              trailing={
                                p.net_sales != null ? (
                                  <FinancialValue amount={p.net_sales} currency="ج.م" level="inline" />
                                ) : (
                                  <Text numeric translate={false} style={{ fontFamily: fonts.bold, color: c.text }}>
                                    {qty != null
                                      ? `\u2066${Number(qty).toLocaleString('en-US', { maximumFractionDigits: 2 })}×\u2069`
                                      : '—'}
                                  </Text>
                                )
                              }
                            />
                          );
                        })
                      )}
                    </MadarSurface>

                    <MadarSurface style={{ flex: 1, gap: spacing.sm }}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                        {t('intelligence.product.declining', { defaultValue: 'أصناف متراجعة' })}
                      </Text>
                      {decliningProducts.length === 0 ? (
                        <Text style={{ fontSize: typography.caption, color: c.textMuted }}>—</Text>
                      ) : (
                        decliningProducts.map((p, idx) => {
                          const qty = p.current_quantity ?? p.quantity;
                          const pct = formatSignedPct(p.quantity_change_percent ?? p.percent_delta);
                          return (
                            <DenseRow
                              key={`dec-${p.product_id ?? idx}-${idx}`}
                              primary={p.name || `\u2066#${idx + 1}\u2069`}
                              secondary={
                                p.orders_containing != null
                                  ? `\u2066${p.orders_containing}\u2069 ${t('intelligence.hero.orders')}`
                                  : undefined
                              }
                              showDivider={idx < decliningProducts.length - 1}
                              leading={
                                <View
                                  style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: radius.button,
                                    backgroundColor: c.softDanger,
                                    borderWidth: 1,
                                    borderColor: c.softDangerBorder,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <AppIcon name="trending-down" size={16} color={c.danger} weight="bold" />
                                </View>
                              }
                              status={pct ? <AppBadge label={pct} tone="danger" /> : undefined}
                              trailing={
                                p.net_sales != null ? (
                                  <FinancialValue amount={p.net_sales} currency="ج.م" level="inline" />
                                ) : (
                                  <Text numeric translate={false} style={{ fontFamily: fonts.bold, color: c.text }}>
                                    {qty != null
                                      ? `\u2066${Number(qty).toLocaleString('en-US', { maximumFractionDigits: 2 })}×\u2069`
                                      : '—'}
                                  </Text>
                                )
                              }
                            />
                          );
                        })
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
                          ? `\u2066${Number(pair.params.current_rate).toFixed(1)}%\u2069`
                          : undefined;
                      return (
                        <DenseRow
                          key={`pair-${idx}`}
                          primary={`${anchor} + ${attached}`}
                          secondary={
                            pair.params?.pair_count != null
                              ? `\u2066${pair.params.pair_count} / ${pair.params.anchor_baskets ?? '—'}\u2069`
                              : undefined
                          }
                          showDivider={idx < pairOpportunities.length - 1}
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
                    attentionList.map((obs, idx) => {
                      const copy = resolveAttentionCopy(obs, t);
                      return (
                        <DenseRow
                          key={`att-${obs.key}-${idx}`}
                          primary={copy.title}
                          secondary={copy.body}
                          meta={
                            obs.evidence?.current != null ? formatEvidenceMetric(obs.evidence.current) : undefined
                          }
                          showDivider={idx < attentionList.length - 1}
                          onPress={() => setSelectedAttention(obs)}
                        />
                      );
                    })
                  )}
                </MadarSurface>

                {dataHealthState || dataHealthPayload ? (
                  <MadarSurface style={{ gap: spacing.xs }}>
                    <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                        {t('intelligence.dataHealth.title', { defaultValue: 'سلامة وتغطية البيانات' })}
                      </Text>
                      <AppBadge
                        label={
                          dataHealthState
                            ? t(`intelligence.dataHealth.state.${dataHealthState}`, {
                                defaultValue: DATA_HEALTH_STATE_AR[String(dataHealthState)] ?? String(dataHealthState),
                              })
                            : t('intelligence.attention.stableBadge', { defaultValue: 'سليمة' })
                        }
                        tone={
                          dataHealthState === 'READY' || dataHealthState === 'HEALTHY' || !dataHealthState
                            ? 'success'
                            : 'warning'
                        }
                      />
                    </View>
                    {data?.coverage ? (
                      <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                        {`${t('intelligence.scope.selectBranches')}: ${data.coverage.effective_branch_count ?? 1} / ${data.coverage.authorized_branch_count ?? 1}`}
                      </Text>
                    ) : null}
                    {dataHealthCategories.length > 0 ? (
                      <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                        {dataHealthCategories.map((cat, idx) => {
                          const catState = String(cat.state ?? 'READY');
                          const explanation = cat.explanation_key
                            ? t(cat.explanation_key, {
                                defaultValue: t(`intelligence.dataHealth.${cat.explanation_key}`, {
                                  defaultValue: '',
                                }),
                              })
                            : '';
                          const nextStep = cat.next_step_key
                            ? t(cat.next_step_key, {
                                defaultValue: t(`intelligence.dataHealth.${cat.next_step_key}`, {
                                  defaultValue: '',
                                }),
                              })
                            : '';
                          const secondaryText = [explanation, nextStep].filter(Boolean).join(' · ') || undefined;
                          return (
                            <DenseRow
                              key={`${cat.key}-${idx}`}
                              primary={t(`intelligence.dataHealth.category.${cat.key}`, {
                                defaultValue: DATA_HEALTH_CATEGORY_AR[cat.key] ?? cat.key.replace(/_/g, ' '),
                              })}
                              secondary={secondaryText}
                              status={
                                <AppBadge
                                  label={t(`intelligence.dataHealth.state.${catState}`, {
                                    defaultValue: DATA_HEALTH_STATE_AR[catState] ?? catState,
                                  })}
                                  tone={catState === 'READY' || catState === 'HEALTHY' ? 'success' : 'warning'}
                                />
                              }
                            />
                          );
                        })}
                      </View>
                    ) : null}
                  </MadarSurface>
                ) : null}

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

      {/* Attention Evidence & Drill-down Sheet */}
      <AppBottomSheet
        visible={Boolean(selectedAttention)}
        onClose={() => setSelectedAttention(null)}
        title={selectedAttention ? resolveAttentionCopy(selectedAttention, t).title : ''}
        size="form"
        footer={
          selectedAttention
            ? (() => {
                const copy = resolveAttentionCopy(selectedAttention, t);
                return (
                  <View style={[flexRow, { gap: spacing.sm }]}>
                    <AppButton
                      title={t('common.close', { defaultValue: 'إغلاق' })}
                      variant="secondary"
                      style={{ flex: 1 }}
                      onPress={() => setSelectedAttention(null)}
                    />
                    <AppButton
                      title={copy.ctaLabel}
                      variant="primary"
                      style={{ flex: 1 }}
                      onPress={() => {
                        const kind = copy.ctaKind;
                        setSelectedAttention(null);
                        if (kind === 'refunds') navigation.navigate('Refunds');
                        else if (kind === 'discounts') navigation.navigate('Sales');
                        else if (kind === 'reconciliation') navigation.navigate('RegisterReconciliation');
                        else if (kind === 'channels') setWorkspace('branches');
                        else setWorkspace('sales');
                      }}
                    />
                  </View>
                );
              })()
            : undefined
        }
      >
        {selectedAttention ? (
          (() => {
            const copy = resolveAttentionCopy(selectedAttention, t);
            return (
              <View style={{ gap: spacing.md }}>
                {copy.body ? (
                  <Text style={{ fontSize: typography.body, color: c.text, ...textStart }}>
                    {copy.body}
                  </Text>
                ) : null}
                {selectedAttention.evidence ? (
                  <MadarSurface padded={false}>
                    {selectedAttention.evidence.current != null ? (
                      <DenseRow
                        primary={t('intelligence.attention.why.current', { defaultValue: 'القيمة في الفترة الحالية' })}
                        trailing={<Text numeric translate={false} style={{ fontFamily: fonts.bold, color: c.text }}>{formatEvidenceMetric(selectedAttention.evidence.current)}</Text>}
                      />
                    ) : null}
                    {selectedAttention.evidence.baseline != null ? (
                      <DenseRow
                        primary={t('intelligence.attention.why.baseline', { defaultValue: 'القيمة في فترة المقارنة' })}
                        trailing={<Text numeric translate={false} style={{ fontFamily: fonts.bold, color: c.text }}>{formatEvidenceMetric(selectedAttention.evidence.baseline)}</Text>}
                      />
                    ) : null}
                    {selectedAttention.evidence.difference != null ? (
                      <DenseRow
                        primary={t('intelligence.attention.why.difference', { defaultValue: 'الفرق' })}
                        showDivider={false}
                        trailing={<Text numeric translate={false} style={{ fontFamily: fonts.bold, color: c.text }}>{formatEvidenceMetric(selectedAttention.evidence.difference)}</Text>}
                      />
                    ) : null}
                  </MadarSurface>
                ) : null}
              </View>
            );
          })()
        ) : null}
      </AppBottomSheet>

      {/* Multi-Branch Scope Refinement Dialog / Sheet */}
      <AppBottomSheet
        visible={branchSheetOpen}
        onClose={() => setBranchSheetOpen(false)}
        title={t('intelligence.scope.selectBranches')}
        size="form"
        footer={
          <View style={[flexRow, { justifyContent: 'space-between', gap: spacing.sm }]}>
            <AppButton
              title={t('intelligence.scope.useAll')}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setSelectedIds([])}
            />
            <AppButton
              title={t('common.done', { defaultValue: 'تم' })}
              variant="primary"
              style={{ flex: 1 }}
              onPress={() => setBranchSheetOpen(false)}
            />
          </View>
        }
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
                <AppIcon
                  name={checked ? 'check-box' : 'check-box-outline-blank'}
                  size={20}
                  color={checked ? c.primary : c.textMuted}
                  weight={checked ? 'fill' : 'regular'}
                />
                <Text style={{ flex: 1, fontFamily: fonts.medium, color: c.text, ...textStart }}>
                  {`\u2068${branch.name}\u2069`}
                </Text>
              </Pressable>
            );
          })}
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
