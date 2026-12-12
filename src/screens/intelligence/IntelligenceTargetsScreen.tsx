import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet, AppScreen, ModuleHeader } from '@/components/layout';
import {
  AppAmountInput,
  AppBadge,
  AppButton,
  AppDatePicker,
  AppIcon,
  AppIconButton,
  AppInput,
  AppSegmentedControl,
  AppSelect,
  AppText as Text,
} from '@/components/ui';
import {
  AppEmptyState,
  AppErrorState,
  AppInlineAlert,
  AppLoadingState,
  useToast,
} from '@/components/feedback';
import { FinancialValue, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import {
  intelligenceTargetsAPI,
  type SalesTarget,
  type TargetPerformance,
  type TargetPeriodType,
  type TargetRevision,
  type TargetScopeType,
} from '@/api/intelligence';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { canUseGlobalView, hasPermission } from '@/utils/permissions';
import { calendarDateText, dateText, moneyNumberText, normalizeCurrencyLabel } from '@/utils/format';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { resolveReportKpiBasis } from '@/screens/reports/ReportSummaryCards';

const PERIODS: TargetPeriodType[] = ['DAILY', 'WEEKLY', 'MONTHLY'];

function extractApiCode(error: unknown): string | undefined {
  return (error as { response?: { data?: { code?: string } } })?.response?.data?.code;
}

function formatInlineMoney(val: string | number | null | undefined, currency?: string | null): string {
  if (val == null) return '—';
  const num = Number(val);
  if (!Number.isFinite(num)) return '—';
  return `\u2066${moneyNumberText(num)}\u2069 ${normalizeCurrencyLabel(currency)}`;
}

export function IntelligenceTargetsScreen({
  navigation,
}: {
  navigation: { goBack: () => void; canGoBack?: () => boolean };
}) {
  const c = useColors();
  const { t } = useTranslation();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);

  const isGlobalView = Boolean(viewMode === 'global' && canUseGlobalView(user));
  const effectiveBranchId = activeBranch?.id ? String(activeBranch.id) : '';
  const canManage = hasPermission(user, 'manage_intelligence_targets');

  const [scopeType, setScopeType] = useState<TargetScopeType>(
    isGlobalView ? 'GLOBAL' : 'BRANCH',
  );
  const [branchId, setBranchId] = useState<string>(effectiveBranchId);
  const [periodType, setPeriodType] = useState<TargetPeriodType>('DAILY');
  const [evaluationDate, setEvaluationDate] = useState<string>('');

  const [performance, setPerformance] = useState<TargetPerformance | null>(null);
  const [targets, setTargets] = useState<SalesTarget[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [targetValue, setTargetValue] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [historyTarget, setHistoryTarget] = useState<SalesTarget | null>(null);
  const [history, setHistory] = useState<TargetRevision[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const accessibleBranches = useMemo(
    () =>
      (branches ?? [])
        .filter((b) => Boolean(b?.id))
        .map((b) => ({ id: String(b.id), name: b.name || String(b.id) })),
    [branches],
  );

  const resolvedScopeType: TargetScopeType = isGlobalView ? scopeType : 'BRANCH';
  const resolvedBranchId =
    resolvedScopeType === 'BRANCH'
      ? isGlobalView
        ? branchId
        : effectiveBranchId
      : '';

  const selectedBranchName =
    accessibleBranches.find((b) => b.id === resolvedBranchId)?.name ||
    activeBranch?.name ||
    '';

  const scopeTitle =
    resolvedScopeType === 'GLOBAL'
      ? t('intelligence.targets.global')
      : selectedBranchName || t('intelligence.targets.branch');

  useEffect(() => {
    if (!isGlobalView && effectiveBranchId) {
      setBranchId(effectiveBranchId);
    }
  }, [effectiveBranchId, isGlobalView]);

  const load = useCallback(
    async (requestedDate?: string) => {
      if (resolvedScopeType === 'BRANCH' && !resolvedBranchId) {
        setLoading(false);
        setLoadError(t('intelligence.targets.noBranch'));
        return;
      }
      setLoading(true);
      setLoadError(null);
      try {
        const requested = requestedDate !== undefined ? requestedDate : evaluationDate;
        const [result, targetRows] = await Promise.all([
          intelligenceTargetsAPI.performance({
            scope_type: resolvedScopeType,
            ...(resolvedScopeType === 'BRANCH' ? { branch_id: resolvedBranchId } : {}),
            period_type: periodType,
            ...(requested ? { date: requested } : {}),
          }),
          intelligenceTargetsAPI.list(),
        ]);
        setPerformance(result);
        setTargets(targetRows);
        setTargetDate(result.period.start);
      } catch (err) {
        setPerformance(null);
        setLoadError(extractApiCode(err) || 'request_failed');
      } finally {
        setLoading(false);
      }
    },
    [evaluationDate, periodType, resolvedBranchId, resolvedScopeType, t],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const scopedTargets = useMemo(
    () =>
      targets.filter((item) =>
        resolvedScopeType === 'GLOBAL'
          ? item.scope_type === 'GLOBAL'
          : item.scope_type === 'BRANCH' && String(item.branch_id) === String(resolvedBranchId),
      ),
    [resolvedBranchId, resolvedScopeType, targets],
  );

  const scopeSelectOptions = useMemo(() => {
    const opts: Array<{ label: string; value: string }> = [];
    if (isGlobalView) {
      opts.push({ label: t('intelligence.targets.global'), value: 'GLOBAL' });
    }
    for (const b of accessibleBranches) {
      opts.push({ label: b.name, value: b.id });
    }
    return opts;
  }, [accessibleBranches, isGlobalView, t]);

  const periodOptions = useMemo(
    () =>
      PERIODS.map((p) => ({
        value: p,
        label: t(`intelligence.targets.periods.${p.toLowerCase()}`),
      })),
    [t],
  );

  const openTargetForm = () => {
    if (!performance) return;
    setTargetDate(performance.period.start);
    setTargetValue(performance.target?.amount ?? '');
    setReason('');
    setSaveMessage(null);
    setShowForm(true);
  };

  const openHistory = async (target: SalesTarget) => {
    setHistoryTarget(target);
    setHistoryLoading(true);
    try {
      setHistory(await intelligenceTargetsAPI.history(target.id));
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSaveTarget = async () => {
    if (!performance || !targetDate || !targetValue.trim()) return;
    const existingForDate = scopedTargets.find(
      (item) => item.period_type === periodType && item.period_start === targetDate,
    );
    const targetToRevise =
      performance.target && performance.period.start === targetDate
        ? performance.target.id
        : existingForDate?.id;

    if (targetToRevise && reason.trim().length < 3) {
      setSaveMessage(t('intelligence.targets.targetReasonError'));
      return;
    }

    setSaving(true);
    setSaveMessage(null);
    try {
      if (targetToRevise) {
        await intelligenceTargetsAPI.revise(targetToRevise, {
          target_value: targetValue.trim(),
          reason: reason.trim(),
        });
      } else {
        await intelligenceTargetsAPI.create({
          scope_type: resolvedScopeType,
          ...(resolvedScopeType === 'BRANCH' ? { branch_id: resolvedBranchId } : {}),
          period_type: periodType,
          period_start: targetDate,
          target_value: targetValue.trim(),
          reason: reason.trim() || undefined,
        });
      }
      setShowForm(false);
      setTargetValue('');
      setReason('');
      toast.show(t('intelligence.targets.saved'), 'success');
      await load(targetDate);
    } catch (err: unknown) {
      const code = extractApiCode(err);
      const fieldErrors = (err as { response?: { data?: { errors?: Record<string, unknown> } } })
        ?.response?.data?.errors;
      setSaveMessage(
        code === 'target_already_exists'
          ? t('intelligence.targets.duplicate')
          : fieldErrors?.target_value
            ? t('intelligence.targets.targetValueError')
            : fieldErrors?.reason
              ? t('intelligence.targets.targetReasonError')
              : t('intelligence.targets.saveError'),
      );
    } finally {
      setSaving(false);
    }
  };

  const errorTitle =
    loadError === 'intelligence_disabled'
      ? t('intelligence.targets.disabled')
      : loadError === 'global_scope_incomplete' || loadError === 'global_scope_denied'
        ? t('intelligence.targets.globalRestricted')
        : loadError === 'certified_sales_unavailable'
          ? t('intelligence.targets.certifiedSalesUnavailable')
          : loadError === 'request_failed' || !loadError
            ? t('intelligence.targets.loadError', { defaultValue: 'تعذر تحميل بيانات الأهداف' })
            : loadError;

  const progressRatio =
    performance?.achievement_percent != null
      ? Math.min(100, Math.max(0, performance.achievement_percent))
      : 0;

  const kpiBasis = resolveReportKpiBasis(4, width);
  const actualNum = performance?.actual?.amount != null && Number.isFinite(Number(performance.actual.amount))
    ? Number(performance.actual.amount)
    : null;
  const usualNum =
    performance?.usual_baseline?.available &&
    performance.usual_baseline.amount != null &&
    Number.isFinite(Number(performance.usual_baseline.amount))
      ? Number(performance.usual_baseline.amount)
      : null;
  const targetNum =
    performance?.target?.amount != null && Number.isFinite(Number(performance.target.amount))
      ? Number(performance.target.amount)
      : null;
  const resolvedCurrency =
    performance?.target?.currency ?? performance?.actual?.currency ?? 'ج.م';

  return (
    <AppScreen title={t('intelligence.targets.title')} noHeader scroll>
      <ModuleHeader
        eyebrow={t('intelligence.title', { defaultValue: 'رؤى مدار' })}
        title={t('intelligence.targets.title')}
        subtitle={t('intelligence.targets.subtitle')}
        onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
        onRefresh={() => void load()}
        refreshing={loading}
        actions={
          canManage && performance ? (
            <AppButton
              title={
                performance.target
                  ? t('intelligence.targets.reviseTarget')
                  : t('intelligence.targets.createTarget')
              }
              leftIcon={performance.target ? 'edit' : 'add'}
              size="sm"
              variant="primary"
              onPress={openTargetForm}
            />
          ) : undefined
        }
      />

      <View style={{ gap: spacing.lg }}>
        {/* Toolbar: Scope + Period Type + Evaluation Date */}
        <MadarSurface style={{ gap: spacing.sm }}>
          <View
            style={[
              isWide ? flexRow : { flexDirection: 'column' },
              { gap: spacing.md, alignItems: isWide ? 'flex-end' : 'stretch' },
            ]}
          >
            <View style={{ flex: 1 }}>
              {isGlobalView ? (
                <AppSelect
                  label={t('intelligence.targets.scope')}
                  value={resolvedScopeType === 'GLOBAL' ? 'GLOBAL' : resolvedBranchId}
                  options={scopeSelectOptions}
                  onChange={(val: string) => {
                    if (val === 'GLOBAL') {
                      setScopeType('GLOBAL');
                    } else {
                      setScopeType('BRANCH');
                      setBranchId(val);
                    }
                  }}
                />
              ) : (
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: typography.caption, fontFamily: fonts.bold, color: c.textMuted, ...textStart }}>
                    {t('intelligence.targets.scope')}
                  </Text>
                  <View
                    style={{
                      minHeight: 44,
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.control,
                      borderWidth: 1,
                      borderColor: c.borderSubtle,
                      backgroundColor: c.surfaceMuted,
                      ...flexRow,
                      alignItems: 'center',
                      gap: spacing.xs + 2,
                    }}
                  >
                    <AppIcon name="store" size={16} color={c.accent} weight="duotone" />
                    <Text style={{ fontFamily: fonts.bold, color: c.text, ...textStart }} numberOfLines={1}>
                      {`\u2068${scopeTitle}\u2069\u200F`}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            <View style={{ flex: 1, gap: 6 }}>
              <Text
                style={{
                  fontSize: typography.caption,
                  fontFamily: fonts.bold,
                  color: c.textMuted,
                  ...textStart,
                }}
              >
                {t('intelligence.targets.period')}
              </Text>
              <AppSegmentedControl
                options={periodOptions}
                value={periodType}
                onChange={setPeriodType}
              />
            </View>

            <View style={{ flex: 1 }}>
              <AppDatePicker
                label={t('intelligence.targets.date')}
                value={evaluationDate || performance?.period.start || ''}
                onChange={(val) => setEvaluationDate(val)}
              />
            </View>
          </View>
        </MadarSurface>

        {loading ? <AppLoadingState message={t('intelligence.targets.loading')} /> : null}

        {!loading && loadError ? (
          <AppErrorState
            title={errorTitle}
            message={
              loadError === 'plan_feature_disabled'
                ? t('intelligence.targets.featureUnavailable')
                : t('intelligence.targets.retryHint')
            }
            retryLabel={t('intelligence.targets.retry')}
            onRetry={() => void load()}
          />
        ) : null}

        {!loading && !loadError && performance ? (
          <>
            {/* Performance Overview Section */}
            <MadarSurface style={{ gap: spacing.md }}>
              <View
                style={[
                  flexRow,
                  {
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: spacing.sm,
                    flexWrap: 'wrap',
                  },
                ]}
              >
                <View style={{ gap: 3 }}>
                  <Text style={{ fontSize: typography.caption, fontFamily: fonts.bold, color: c.accent, ...textStart }}>
                    {`\u2068${scopeTitle}\u2069\u200F`}
                  </Text>
                  <Text
                    style={{
                      fontFamily: fonts.bold,
                      fontSize: typography.h3,
                      color: c.text,
                      ...textStart,
                    }}
                  >
                    {t('intelligence.targets.performance')}
                  </Text>
                  <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                    {performance.period.start === performance.period.end
                      ? calendarDateText(performance.period.start)
                      : `${calendarDateText(performance.period.start)} → ${calendarDateText(performance.period.end)}`}
                    {performance.period.timezone ? `\u200F · \u2066${performance.period.timezone}\u2069` : ''}
                  </Text>
                </View>

                <AppBadge
                  label={t(
                    `intelligence.targets.periodState.${performance.period.state.toLowerCase()}`,
                  )}
                  tone={
                    performance.period.state === 'IN_PROGRESS'
                      ? 'info'
                      : performance.period.state === 'CLOSED'
                        ? 'neutral'
                        : 'warning'
                  }
                />
              </View>

              {!performance.target ? (
                <View
                  style={[
                    flexRow,
                    {
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: spacing.sm,
                      padding: spacing.md,
                      borderRadius: radius.card,
                      backgroundColor: c.selectedSurface,
                      borderWidth: 1,
                      borderColor: c.softPrimaryBorder,
                    },
                  ]}
                >
                  <View style={[flexRow, { flex: 1, alignItems: 'center', gap: spacing.sm }]}>
                    <AppIcon name="track-changes" size={20} color={c.accent} weight="duotone" />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontFamily: fonts.bold, color: c.text, ...textStart }}>
                        {t('intelligence.targets.noTarget')}
                      </Text>
                      <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                        {t('intelligence.targets.noTargetDescription')}
                      </Text>
                    </View>
                  </View>
                  {canManage ? (
                    <AppButton
                      title={t('intelligence.targets.createTarget')}
                      size="sm"
                      variant="secondary"
                      leftIcon="add"
                      onPress={openTargetForm}
                    />
                  ) : null}
                </View>
              ) : null}

              {/* Clean 4-Card Equal-Height MetricBlock Grid (no nested double cards!) */}
              <View style={[flexRow, { gap: spacing.md, flexWrap: 'wrap' }]}>
                <MetricBlock
                  label={t('intelligence.targets.actual')}
                  value={actualNum !== null ? actualNum : '—'}
                  currency={actualNum !== null ? resolvedCurrency : undefined}
                  level="C"
                  tone="positive"
                  hint={
                    performance.actual.state === 'PERIOD_NOT_STARTED'
                      ? t('intelligence.targets.notStartedYet')
                      : performance.actual.state === 'NO_CERTIFIED_SALES_RECORDED'
                        ? t('intelligence.targets.noSales')
                        : t('intelligence.targets.certifiedSales')
                  }
                  style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: 156 }}
                />

                <MetricBlock
                  label={t('intelligence.targets.usual')}
                  value={usualNum !== null ? usualNum : t('intelligence.targets.unavailable')}
                  currency={usualNum !== null ? (performance.usual_baseline.currency ?? resolvedCurrency) : undefined}
                  level="C"
                  tone="info"
                  hint={
                    performance.usual_baseline.available
                      ? t('intelligence.targets.usualNote')
                      : t('intelligence.targets.noBaseline')
                  }
                  style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: 156 }}
                />

                <MetricBlock
                  label={t('intelligence.targets.target')}
                  value={targetNum !== null ? targetNum : t('intelligence.targets.notConfigured')}
                  currency={targetNum !== null ? resolvedCurrency : undefined}
                  level="C"
                  tone={targetNum !== null ? 'info' : 'neutral'}
                  hint={
                    performance.target
                      ? t('intelligence.targets.targetRevision', {
                          revision: performance.target.revision,
                        })
                      : t('intelligence.targets.targetNeeded')
                  }
                  style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: 156 }}
                />

                <MetricBlock
                  label={t('intelligence.targets.achievement')}
                  value={
                    performance.achievement_percent == null
                      ? '—'
                      : `\u2066${performance.achievement_percent.toFixed(1)}%\u2069`
                  }
                  level="C"
                  tone={
                    performance.achievement_percent == null
                      ? 'neutral'
                      : performance.achievement_percent >= 100
                        ? 'positive'
                        : 'warning'
                  }
                  hint={
                    performance.period.state === 'FUTURE'
                      ? t('intelligence.targets.notStartedYet')
                      : performance.target?.amount === '0.0000'
                        ? t('intelligence.targets.zeroTarget')
                        : t('intelligence.targets.achievementNote')
                  }
                  style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: 156 }}
                />
              </View>

              {performance.period.state === 'FUTURE' ? (
                <AppInlineAlert
                  tone="info"
                  message={t('intelligence.targets.futurePeriodNotice', {
                    defaultValue: 'هذه الفترة لم تبدأ بعد؛ سيتم احتساب نسبة الإنجاز تلقائياً فور بدء الفترة وتسجيل مبيعات معتمدة.',
                  })}
                />
              ) : performance.target && Number(performance.target.amount) === 0 ? (
                <AppInlineAlert
                  tone="warning"
                  message={t('intelligence.targets.zeroTargetProgress', {
                    defaultValue: 'قيمة الهدف مضبوطة على صفر؛ حدّث قيمة الهدف لعرض نسبة التقدم والإنجاز.',
                  })}
                />
              ) : null}

              {/* Progress Bar */}
              {performance.target && performance.achievement_percent != null ? (
                <View style={{ gap: spacing.xs + 1 }}>
                  <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                    <Text style={{ fontSize: typography.caption, fontFamily: fonts.bold, color: c.textMuted }}>
                      {t('intelligence.targets.progress')}
                    </Text>
                    <Text numeric translate={false} style={{ fontFamily: fonts.bold, color: c.text }}>
                      {`\u2066${Math.round(performance.achievement_percent)}%\u2069`}
                    </Text>
                  </View>
                  <View
                    style={{
                      height: 10,
                      borderRadius: radius.pill,
                      backgroundColor: c.surfaceMuted,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        width: `${progressRatio}%`,
                        height: '100%',
                        borderRadius: radius.pill,
                        backgroundColor:
                          Number(performance.overachievement_amount) > 0 ? c.success : c.primary,
                      }}
                    />
                  </View>
                  <View style={[flexRow, { justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.xs }]}>
                    <Text style={{ fontSize: typography.caption, color: c.textMuted }}>
                      {Number(performance.overachievement_amount) > 0
                        ? t('intelligence.targets.overachieved', {
                            amount: formatInlineMoney(performance.overachievement_amount, resolvedCurrency),
                          })
                        : t('intelligence.targets.remaining', {
                            amount: formatInlineMoney(performance.remaining_amount, resolvedCurrency),
                          })}
                    </Text>
                    <Text style={{ fontSize: typography.caption, color: c.textMuted }}>
                      {performance.period.partial
                        ? t('intelligence.targets.partialPeriod')
                        : t('intelligence.targets.closedPeriod')}
                    </Text>
                  </View>
                </View>
              ) : null}
            </MadarSurface>

            {/* Saved Targets List */}
            <MadarSection
              title={t('intelligence.targets.savedTargets')}
              action={<AppBadge label={String(scopedTargets.length)} tone="neutral" />}
            >
              {scopedTargets.length === 0 ? (
                <AppEmptyState
                  title={t('intelligence.targets.savedTargets')}
                  message={t('intelligence.targets.noSavedTargets')}
                />
              ) : (
                <MadarSurface padded={false} style={{ overflow: 'hidden' }}>
                  {scopedTargets.map((target, idx) => {
                    const isLast = idx === scopedTargets.length - 1;
                    const amtNum = Number(target.target_value);
                    return (
                      <View
                        key={target.id}
                        style={{
                          ...flexRow,
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: spacing.sm,
                          paddingHorizontal: spacing.md + 2,
                          paddingVertical: spacing.md,
                          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
                          borderBottomColor: c.borderSubtle,
                        }}
                      >
                        <View style={{ flex: 1, minWidth: 180, gap: 3, alignItems: 'flex-start' }}>
                          <FinancialValue
                            amount={Number.isFinite(amtNum) ? amtNum : target.target_value}
                            currency={target.currency ?? resolvedCurrency}
                            level="inline"
                            align="start"
                          />
                          <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                            {`${t(`intelligence.targets.periods.${target.period_type.toLowerCase()}`)} · ${
                              target.period_start === target.period_end
                                ? calendarDateText(target.period_start)
                                : `${calendarDateText(target.period_start)} → ${calendarDateText(target.period_end)}`
                            }`}
                          </Text>
                        </View>
                        <View style={[flexRow, { alignItems: 'center', gap: spacing.xs + 2 }]}>
                          <AppBadge
                            label={t('intelligence.targets.revisionShort', {
                              revision: target.revision,
                            })}
                            tone="neutral"
                          />
                          <AppButton
                            title={t('intelligence.targets.evaluate')}
                            size="sm"
                            variant="secondary"
                            onPress={() => {
                              setPeriodType(target.period_type);
                              setEvaluationDate(target.period_start);
                            }}
                          />
                          <AppIconButton
                            icon="history"
                            accessibilityLabel={t('intelligence.targets.showHistory')}
                            onPress={() => void openHistory(target)}
                          />
                        </View>
                      </View>
                    );
                  })}
                </MadarSurface>
              )}
            </MadarSection>
          </>
        ) : null}
      </View>

      {/* Create / Revise Target Form Bottom Sheet */}
      <AppBottomSheet
        visible={canManage && showForm && Boolean(performance)}
        onClose={() => setShowForm(false)}
        title={
          performance?.target
            ? t('intelligence.targets.reviseTarget')
            : t('intelligence.targets.createTarget')
        }
        subtitle={`\u2068${scopeTitle}\u2069\u200F`}
        size="form"
        footer={
          <View style={[flexRow, { gap: spacing.sm }]}>
            <AppButton
              title={t('intelligence.targets.cancel')}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setShowForm(false)}
            />
            <AppButton
              title={t('intelligence.targets.save')}
              variant="primary"
              style={{ flex: 1 }}
              loading={saving}
              onPress={() => void handleSaveTarget()}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <View
            style={[
              isWide ? flexRow : { flexDirection: 'column' },
              { gap: spacing.sm },
            ]}
          >
            <View style={{ flex: 1 }}>
              <AppDatePicker
                label={t('intelligence.targets.targetPeriod')}
                value={targetDate}
                disabled={Boolean(performance?.target)}
                onChange={setTargetDate}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppAmountInput
                label={t('intelligence.targets.targetValue')}
                value={targetValue}
                onChangeText={setTargetValue}
                currency={resolvedCurrency}
                placeholder="0.00"
              />
            </View>
          </View>

          <AppInput
            label={t('intelligence.targets.reason')}
            value={reason}
            onChangeText={setReason}
          />

          {saveMessage ? <AppInlineAlert tone="danger" message={saveMessage} /> : null}
        </View>
      </AppBottomSheet>

      {/* Revision History Sheet */}
      <AppBottomSheet
        visible={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={t('intelligence.targets.history')}
        size="form"
        footer={
          <AppButton
            title={t('common.close', { defaultValue: 'إغلاق' })}
            variant="secondary"
            onPress={() => setHistoryTarget(null)}
          />
        }
      >
        <View style={{ gap: spacing.sm }}>
          {historyLoading ? (
            <AppLoadingState message={t('intelligence.targets.loadingHistory')} />
          ) : history.length === 0 ? (
            <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
              {t('intelligence.targets.noHistory')}
            </Text>
          ) : (
            <MadarSurface padded={false} style={{ overflow: 'hidden' }}>
              {history.map((rev, idx) => {
                const isLast = idx === history.length - 1;
                const newNum = Number(rev.new_value);
                return (
                  <View
                    key={rev.id}
                    style={{
                      ...flexRow,
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: spacing.sm,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm + 2,
                      borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
                      borderBottomColor: c.borderSubtle,
                    }}
                  >
                    <View style={{ flex: 1, gap: 2, alignItems: 'flex-start' }}>
                      <FinancialValue
                        amount={Number.isFinite(newNum) ? newNum : rev.new_value}
                        currency={historyTarget?.currency ?? resolvedCurrency}
                        level="inline"
                        align="start"
                      />
                      <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                        {`${
                          rev.previous_value
                            ? t('intelligence.targets.changedFrom', {
                                amount: formatInlineMoney(rev.previous_value, historyTarget?.currency),
                              })
                            : t('intelligence.targets.initialValue')
                        }${rev.reason ? ` — ${rev.reason}` : ''}`}
                      </Text>
                    </View>
                    {rev.created_at ? (
                      <Text style={{ fontSize: typography.caption, color: c.textCaption }}>
                        {dateText(rev.created_at)}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </MadarSurface>
          )}
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}
