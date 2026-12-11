import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet, AppScreen, ModuleHeader } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppDatePicker,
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
import { DenseRow, MadarSurface, MetricBlock } from '@/components/madar';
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
import { money } from '@/utils/format';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

const PERIODS: TargetPeriodType[] = ['DAILY', 'WEEKLY', 'MONTHLY'];

function extractApiCode(error: unknown): string | undefined {
  return (error as { response?: { data?: { code?: string } } })?.response?.data?.code;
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

  const formatAmt = (val: string | number | null | undefined, currency?: string | null) => {
    if (val == null) return '—';
    const num = Number(val);
    if (!Number.isFinite(num)) return '—';
    return money(num, currency ?? performance?.target?.currency ?? performance?.actual?.currency);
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

  return (
    <AppScreen title={t('intelligence.targets.title')} noHeader scroll>
      <ModuleHeader
        eyebrow="MADAR INTELLIGENCE"
        title={t('intelligence.targets.title')}
        subtitle={t('intelligence.targets.subtitle')}
        onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
        onRefresh={() => void load()}
        refreshing={loading}
        actions={
          canManage && performance && !showForm ? (
            <AppButton
              title={
                performance.target
                  ? t('intelligence.targets.reviseTarget')
                  : t('intelligence.targets.createTarget')
              }
              icon={
                <MaterialIcons
                  name={performance.target ? 'edit' : 'add'}
                  size={16}
                  color={c.onPrimary}
                />
              }
              size="sm"
              variant="primary"
              onPress={() => {
                setTargetDate(performance.period.start);
                setTargetValue(performance.target?.amount ?? '');
                setReason('');
                setSaveMessage(null);
                setShowForm(true);
              }}
            />
          ) : undefined
        }
      />

      <View style={{ gap: spacing.md }}>
        {/* Toolbar: Scope + Period Type + Evaluation Date */}
        <MadarSurface style={{ gap: spacing.sm }}>
          <View
            style={[
              isWide ? flexRow : { flexDirection: 'column' },
              { gap: spacing.sm, alignItems: isWide ? 'flex-end' : 'stretch' },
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
                <View style={{ gap: 4 }}>
                  <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                    {t('intelligence.targets.scope')}
                  </Text>
                  <View
                    style={{
                      minHeight: 42,
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: c.border,
                      backgroundColor: c.surfaceMuted,
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontFamily: fonts.bold, color: c.text, ...textStart }}>
                      {scopeTitle}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: typography.caption,
                  color: c.textMuted,
                  marginBottom: 4,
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
            {/* Performance Overview Card */}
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
                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                    {scopeTitle}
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
                  <Text numeric style={{ fontSize: typography.caption, color: c.textMuted }}>
                    {`${performance.period.start} → ${performance.period.end} · ${performance.period.timezone}`}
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
                      borderRadius: radius.md,
                      backgroundColor: c.softPrimary,
                      borderWidth: 1,
                      borderColor: c.borderSubtle,
                    },
                  ]}
                >
                  <View style={[flexRow, { flex: 1, alignItems: 'center', gap: spacing.sm }]}>
                    <MaterialIcons name="track-changes" size={20} color={c.primary} />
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
                      variant="primary"
                      onPress={() => {
                        setTargetDate(performance.period.start);
                        setTargetValue('');
                        setReason('');
                        setSaveMessage(null);
                        setShowForm(true);
                      }}
                    />
                  ) : null}
                </View>
              ) : null}

              {/* 4 KPI Grid */}
              <View style={[flexRow, { gap: spacing.md, flexWrap: 'wrap' }]}>
                <View
                  style={{
                    flex: 1,
                    minWidth: 145,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: c.surfaceMuted,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                  }}
                >
                  <MetricBlock
                    label={t('intelligence.targets.actual')}
                    value={formatAmt(performance.actual.amount, performance.actual.currency)}
                  />
                  <Text style={{ fontSize: typography.caption, color: c.textMuted, marginTop: 4, ...textStart }}>
                    {performance.actual.state === 'PERIOD_NOT_STARTED'
                      ? t('intelligence.targets.notStartedYet')
                      : performance.actual.state === 'NO_CERTIFIED_SALES_RECORDED'
                        ? t('intelligence.targets.noSales')
                        : t('intelligence.targets.certifiedSales')}
                  </Text>
                </View>

                <View
                  style={{
                    flex: 1,
                    minWidth: 145,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: c.surfaceMuted,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                  }}
                >
                  <MetricBlock
                    label={t('intelligence.targets.usual')}
                    value={
                      performance.usual_baseline.available
                        ? formatAmt(performance.usual_baseline.amount, performance.usual_baseline.currency)
                        : t('intelligence.targets.unavailable')
                    }
                  />
                  <Text style={{ fontSize: typography.caption, color: c.textMuted, marginTop: 4, ...textStart }}>
                    {performance.usual_baseline.available
                      ? t('intelligence.targets.usualNote')
                      : t('intelligence.targets.noBaseline')}
                  </Text>
                </View>

                <View
                  style={{
                    flex: 1,
                    minWidth: 145,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: c.surfaceMuted,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                  }}
                >
                  <MetricBlock
                    label={t('intelligence.targets.target')}
                    value={
                      performance.target
                        ? formatAmt(performance.target.amount, performance.target.currency)
                        : t('intelligence.targets.notConfigured')
                    }
                  />
                  <Text style={{ fontSize: typography.caption, color: c.textMuted, marginTop: 4, ...textStart }}>
                    {performance.target
                      ? t('intelligence.targets.targetRevision', {
                          revision: performance.target.revision,
                        })
                      : t('intelligence.targets.targetNeeded')}
                  </Text>
                </View>

                <View
                  style={{
                    flex: 1,
                    minWidth: 145,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: c.surfaceMuted,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                  }}
                >
                  <MetricBlock
                    label={t('intelligence.targets.achievement')}
                    value={
                      performance.achievement_percent == null
                        ? '—'
                        : `${performance.achievement_percent.toFixed(1)}%`
                    }
                  />
                  <Text style={{ fontSize: typography.caption, color: c.textMuted, marginTop: 4, ...textStart }}>
                    {performance.period.state === 'FUTURE'
                      ? t('intelligence.targets.notStartedYet')
                      : performance.target?.amount === '0.0000'
                        ? t('intelligence.targets.zeroTarget')
                        : t('intelligence.targets.achievementNote')}
                  </Text>
                </View>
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
                <View style={{ gap: spacing.xs }}>
                  <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                    <Text style={{ fontSize: typography.caption, color: c.textMuted }}>
                      {t('intelligence.targets.progress')}
                    </Text>
                    <Text numeric style={{ fontFamily: fonts.bold, color: c.text }}>
                      {`${Math.round(performance.achievement_percent)}%`}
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
                            amount: formatAmt(performance.overachievement_amount),
                          })
                        : t('intelligence.targets.remaining', {
                            amount: formatAmt(performance.remaining_amount),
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

            {/* Create / Revise Target Form */}
            {canManage && showForm ? (
              <MadarSurface style={{ gap: spacing.md }}>
                <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                  <View style={{ gap: 2 }}>
                    <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                      {t('intelligence.targets.configuration')}
                    </Text>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                      {performance.target
                        ? t('intelligence.targets.reviseTarget')
                        : t('intelligence.targets.createTarget')}
                    </Text>
                  </View>
                  <AppButton
                    title={t('intelligence.targets.cancel')}
                    size="sm"
                    variant="ghost"
                    onPress={() => setShowForm(false)}
                  />
                </View>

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
                      disabled={Boolean(performance.target)}
                      onChange={setTargetDate}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppInput
                      label={t('intelligence.targets.targetValue')}
                      value={targetValue}
                      onChangeText={setTargetValue}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                    />
                  </View>
                </View>

                <AppInput
                  label={t('intelligence.targets.reason')}
                  value={reason}
                  onChangeText={setReason}
                />

                {saveMessage ? (
                  <AppInlineAlert tone="danger" message={saveMessage} />
                ) : null}

                <View style={[flexRow, { justifyContent: 'flex-end' }]}>
                  <AppButton
                    title={t('intelligence.targets.save')}
                    variant="primary"
                    loading={saving}
                    onPress={() => void handleSaveTarget()}
                  />
                </View>
              </MadarSurface>
            ) : null}

            {/* Saved Targets List */}
            <MadarSurface style={{ gap: spacing.sm }}>
              <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                    {t('intelligence.targets.configuration')}
                  </Text>
                  <Text style={{ fontFamily: fonts.bold, fontSize: typography.subtitle, color: c.text, ...textStart }}>
                    {t('intelligence.targets.savedTargets')}
                  </Text>
                </View>
                {canManage && !showForm && !performance.target ? (
                  <AppButton
                    title={t('intelligence.targets.add')}
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      setTargetDate(performance.period.start);
                      setTargetValue('');
                      setReason('');
                      setSaveMessage(null);
                      setShowForm(true);
                    }}
                  />
                ) : null}
              </View>

              {scopedTargets.length === 0 ? (
                <AppEmptyState
                  title={t('intelligence.targets.savedTargets')}
                  message={t('intelligence.targets.noSavedTargets')}
                />
              ) : (
                scopedTargets.map((target) => (
                  <DenseRow
                    key={target.id}
                    primary={formatAmt(target.target_value, target.currency)}
                    secondary={`${t(`intelligence.targets.periods.${target.period_type.toLowerCase()}`)} · ${target.period_start} → ${target.period_end}`}
                    trailing={
                      <View style={[flexRow, { alignItems: 'center', gap: spacing.xs }]}>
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
                    }
                  />
                ))
              )}
            </MadarSurface>
          </>
        ) : null}
      </View>

      {/* Revision History Sheet */}
      <AppBottomSheet
        visible={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={t('intelligence.targets.history')}
      >
        <View style={{ gap: spacing.sm }}>
          {historyLoading ? (
            <AppLoadingState message={t('intelligence.targets.loadingHistory')} />
          ) : history.length === 0 ? (
            <Text style={{ fontSize: typography.small, color: c.textMuted, ...textStart }}>
              {t('intelligence.targets.noHistory')}
            </Text>
          ) : (
            history.map((rev) => (
              <DenseRow
                key={rev.id}
                primary={formatAmt(rev.new_value, historyTarget?.currency)}
                secondary={`${
                  rev.previous_value
                    ? t('intelligence.targets.changedFrom', {
                        amount: formatAmt(rev.previous_value, historyTarget?.currency),
                      })
                    : t('intelligence.targets.initialValue')
                }${rev.reason ? ` — ${rev.reason}` : ''}`}
                meta={rev.created_at ? rev.created_at.slice(0, 16).replace('T', ' ') : ''}
              />
            ))
          )}
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}
