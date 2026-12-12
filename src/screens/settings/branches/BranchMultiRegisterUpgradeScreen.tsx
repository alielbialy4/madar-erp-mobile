import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  branchesManageAPI,
  type BranchMultiRegisterUpgradePreview,
  type BranchRegisterPlanRow,
  type BranchUpgradeOperatorGroup,
} from '@/api/branchesManage';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppIcon, AppInput } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DenseRow, EntityRow, FinancialValue, MadarSection, MadarSurface } from '@/components/madar';
import { AppBanner, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useTu } from '@/i18n/useTu';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { hasFeature, hasPermission } from '@/utils/permissions';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { flexRow, textStart } from '@/constants/layout';

const CHECK_LABELS_AR: Record<string, string> = {
  feature_enabled: 'تفعيل ميزة تعدد أجهزة الكاشير',
  no_open_shift: 'لا توجد وردية مفتوحة حالياً',
  no_open_sessions: 'لا توجد جلسات أدراج مفتوحة',
  active_registers: 'توفر أجهزة كاشير نشطة',
  offline_queue_clear: 'خلو طابور المزامنة غير المتصلة',
  offline_schema_ready: 'جاهزية مخطط العمل دون اتصال',
  offline_schema: 'توافق مخطط التخزين دون اتصال',
  legacy_vault_clean: 'سلامة ربط الخزينة السابقة',
  unique_drawers: 'استقلالية الأدراج النقدية لكل جهاز',
  migrations_current: 'تحديث مخطط قاعدة البيانات',
  session_owned_offline_failed: 'عدم وجود عمليات مزامنة فاشلة على الجلسات',
  session_owned_offline_pending: 'عدم وجود عمليات مزامنة معلّقة على الجلسات',
  permissions_ready: 'جاهزية صلاحيات تعدد الأدراج',
  frontend_version: 'توافق إصدار واجهة الويب',
  mobile_version: 'توافق إصدار تطبيق الجوال',
  no_pending_offline_cash: 'عدم وجود حركات نقدية غير متزامنة',
  no_unresolved_reconciliation: 'عدم وجود فروقات تسوية غير محسومة',
  attribution_audit_clean: 'سلامة إسناد العمليات للأجهزة',
  register_configuration: 'اكتمال إعداد أجهزة الكاشير',
  existing_register_topology_mismatch: 'تطابق هيكل الأجهزة الحالي مع الخطة',
  upgrade_offline_rows_pending_or_failed: 'تسوية سجلات العمل دون اتصال قبل الترقية',
  legacy_vault_financial_account_ready: 'جاهزية الحساب المالي للخزينة السابقة',
  legacy_vault_financial_account_missing: 'الحساب المالي للخزينة السابقة غير موجود',
  legacy_vault_financial_account_invalid: 'الحساب المالي للخزينة السابقة غير صالح',
  legacy_vault_financial_account_ledger_mismatch: 'عدم تطابق دفتر الأستاذ للخزينة السابقة',
  legacy_vault_empty_link_repair: 'إصلاح ربط الخزينة السابقة الفارغة',
  legacy_vault_compatibility_required: 'تجهيز توافق الخزينة السابقة مع النظام الجديد',
  legacy_vault_balance_review_required: 'مراجعة رصيد الخزينة السابقة قبل الترقية',
  legacy_vault_link_conflict: 'تعارض في ربط الحساب المالي للخزينة السابقة',
};

const STATE_FIELD_LABELS_AR: Record<string, string> = {
  vault_id: 'معرّف الخزينة',
  vault_name: 'اسم الخزينة',
  vault_balance: 'رصيد الخزينة',
  legacy_shared_account_retained: 'الاحتفاظ بالحساب المشترك السابق',
  active_register_count: 'عدد الأجهزة النشطة',
  topology_action: 'إجراء هيكل الأجهزة',
  upgrade_plan: 'خطة الترقية',
};

const GROUP_TITLES_AR: Record<string, string> = {
  vault: 'جاهزية خزينة الفرع',
  registers: 'خطة أجهزة الكاشير',
  drawers: 'الأدراج النقدية المستقلة',
  shift: 'الورديات المفتوحة',
  offline: 'طابور المزامنة غير المتصلة',
  financial: 'التسويات المالية',
  history: 'ضمان السجلات التاريخية',
};

const GROUP_STATE_LABELS_AR: Record<string, string> = {
  READY: 'جاهز',
  ACTION_REQUIRED: 'يتطلب إجراء',
  BLOCKED: 'محظور',
};

function readinessCheckLabel(code: unknown): string {
  const codeStr = typeof code === 'string' ? code : String(code ?? '');
  if (!codeStr) return 'فحص جاهزية';
  if (CHECK_LABELS_AR[codeStr]) return CHECK_LABELS_AR[codeStr];
  if (codeStr.startsWith('register_drawer_')) {
    return `ربط الدرج النقدي للجهاز (\u2066${codeStr.replace('register_drawer_', '')}\u2069)`;
  }
  return codeStr.replace(/_/g, ' ');
}

function readinessStatusLabel(status: unknown): string {
  const s = typeof status === 'string' ? status : String(status ?? '');
  if (s === 'PASS') return 'جاهز';
  if (s === 'WARNING') return 'تنبيه';
  if (s === 'FAIL' || s === 'BLOCKER') return 'عائق';
  return s || '—';
}

function canShowVaultAdoptCta(group?: BranchUpgradeOperatorGroup | null): boolean {
  return Boolean(
    group?.key === 'vault' &&
      group.adoptable &&
      (group.classification === 'LEGACY_COMPATIBILITY_REQUIRED' ||
        group.classification === 'EMPTY_LEGACY_LINK_REPAIR'),
  );
}

const DEFAULT_PLAN: BranchRegisterPlanRow[] = [
  { code: 'R1', name: 'جهاز كاشير 1', drawer_name: 'درج كاشير 1' },
  { code: 'R2', name: 'جهاز كاشير 2', drawer_name: 'درج كاشير 2' },
];

export function BranchMultiRegisterUpgradeScreen({
  route,
  navigation,
}: {
  route: { params: { id: string; name?: string } };
  navigation: any;
}) {
  const c = useColors();
  const tx = useTu();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;
  const user = useAuthStore((s) => s.user);
  const canUpgrade =
    (Boolean(user?.is_super_admin) ||
      hasPermission(user, ['configure_pos_registers', 'manage_branches', 'access_admin_routes'])) &&
    hasFeature(user, 'multi_register');
  const branchId = String(route.params.id);

  const [registers, setRegisters] = useState<BranchRegisterPlanRow[]>(DEFAULT_PLAN);
  const [preview, setPreview] = useState<BranchMultiRegisterUpgradePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [adoptConfirmOpen, setAdoptConfirmOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(false);

  const validPlan = useMemo(
    () =>
      registers.length > 0 &&
      registers.every((r) => r.code.trim() !== '' && r.name.trim() !== '' && r.drawer_name.trim() !== ''),
    [registers],
  );

  const trimPlan = useCallback(
    (plan: BranchRegisterPlanRow[]): BranchRegisterPlanRow[] =>
      plan.map((r) => ({
        code: r.code.trim(),
        name: r.name.trim(),
        drawer_name: r.drawer_name.trim(),
      })),
    [],
  );

  const loadPreflight = useCallback(
    async (plan: BranchRegisterPlanRow[] = registers) => {
      setLoading(true);
      setError(null);
      try {
        const res = await branchesManageAPI.getMultiRegisterUpgradePreview(branchId, trimPlan(plan));
        setPreview(extractData<BranchMultiRegisterUpgradePreview>(res) ?? null);
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
      }
    },
    [branchId, registers, trimPlan],
  );

  useEffect(() => {
    if (!canUpgrade) {
      setLoading(false);
      return;
    }
    void loadPreflight(DEFAULT_PLAN);
    mountedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, canUpgrade]);

  useEffect(() => {
    if (!mountedRef.current || !validPlan) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void loadPreflight(registers);
    }, 450);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registers, validPlan]);

  const updateRow = (idx: number, field: keyof BranchRegisterPlanRow, val: string) => {
    setRegisters((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  };

  const groups = preview?.operator_groups ?? preview?.readiness?.operator_groups ?? [];
  const vaultGroup = groups.find((g) => g.key === 'vault') ?? null;
  const vaultPreview = (vaultGroup?.preview ?? preview?.vault_adoption?.preview ?? {}) as Record<string, unknown>;
  const resolvedVaultId = String(
    preview?.current_state?.vault_id ??
      vaultPreview.vault_id ??
      preview?.readiness?.actionable_guidance?.vault_id ??
      '',
  );

  const handleAdoptLegacyVault = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await branchesManageAPI.adoptLegacyVaultForUpgrade(branchId, {
        confirm: true,
        registers: trimPlan(registers),
        ...(resolvedVaultId ? { vault_id: resolvedVaultId } : {}),
      });
      const data = extractData<{ preflight?: BranchMultiRegisterUpgradePreview }>(res);
      if (data?.preflight) setPreview(data.preflight);
      else await loadPreflight(registers);
      setAdoptConfirmOpen(false);
      toast.success(tx('تم اعتماد الخزينة وتحديث فحص الترقية'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleReclassifyVault = async () => {
    if (busy || !resolvedVaultId) return;
    setBusy(true);
    try {
      const res = await branchesManageAPI.reclassifyEmptyLegacyVaultForUpgrade(branchId, {
        confirm: true,
        vault_id: resolvedVaultId,
        registers: trimPlan(registers),
      });
      const data = extractData<{ preflight?: BranchMultiRegisterUpgradePreview }>(res);
      if (data?.preflight) setPreview(data.preflight);
      else await loadPreflight(registers);
      toast.success(tx('تمت إعادة تصنيف ربط الخزينة بنجاح'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmUpgrade = async () => {
    if (busy || !validPlan) return;
    setBusy(true);
    try {
      await branchesManageAPI.upgradeToMultiRegister(branchId, {
        confirm: true,
        registers: trimPlan(registers),
      });
      setConfirmOpen(false);
      toast.success(tx('تمت ترقية الفرع إلى تعدد أجهزة الكاشير بنجاح'));
      navigation.replace('BranchRegisters', { id: branchId, name: route.params.name });
    } catch (err: any) {
      const preflight = err?.response?.data?.data?.preflight;
      if (preflight) setPreview(preflight);
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const currentMode = preview?.current_mode ?? preview?.branch?.register_mode ?? 'legacy_shared_drawer';
  const alreadyUpgraded = Boolean(preview && currentMode !== 'legacy_shared_drawer');
  const ready = Boolean(preview?.readiness?.ready) && validPlan;
  const guidance = preview?.readiness?.actionable_guidance;

  const formatStateValue = (key: string, value: unknown): string => {
    if (key === 'legacy_shared_account_retained') return value ? 'نعم' : 'لا';
    if (key === 'topology_action') {
      if (value === 'create') return 'إنشاء أجهزة وأدراج جديدة';
      if (value === 'reuse_exact') return 'إعادة استخدام الهيكل المطابق';
      return '—';
    }
    if (key === 'upgrade_plan' && Array.isArray(value)) return `\u2066${value.length}\u2069 أجهزة مخططة`;
    if (key === 'vault_id' && value) return `\u2066${String(value).slice(0, 8)}…\u2069`;
    if (value == null || value === '') return '—';
    return String(value);
  };

  const branchDisplayName = preview?.branch?.name ?? route.params.name;

  if (!canUpgrade) {
    return (
      <ListScreenLayout title={tx('ترقية الفرع لتعدد الأجهزة')} onBack={() => navigation.goBack()}>
        <AppErrorState
          message={tx('تتطلب هذه الشاشة صلاحية إدارة أجهزة الكاشير وتفعيل ميزة تعدد الأجهزة في باقة الاشتراك.')}
          onRetry={() => navigation.goBack()}
        />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title={tx('ترقية الفرع لتعدد الأجهزة')}
      subtitle={branchDisplayName ? `\u2068${branchDisplayName}\u2069` : branchId}
      onBack={navigation.goBack}
      onRefresh={() => void loadPreflight(registers)}
      refreshing={loading}
      hero={{
        eyebrow: tx('معالج الترقية'),
        title: branchDisplayName ? `\u2068${branchDisplayName}\u2069` : tx('ترقية أجهزة الفرع'),
        subtitle: alreadyUpgraded
          ? tx('الفرع يعمل بالفعل بوضع تعدد الأجهزة')
          : ready
            ? tx('الفرع جاهز للترقية')
            : tx('أكمل متطلبات الجاهزية قبل الترقية'),
        compact: true,
        actions: alreadyUpgraded ? (
          <AppButton
            title={tx('إدارة أجهزة الفرع')}
            size="sm"
            onPress={() => navigation.replace('BranchRegisters', { id: branchId, name: route.params.name })}
          />
        ) : (
          <View style={{ ...flexRow, gap: spacing.xs + 2 }}>
            <AppButton
              title={tx('إعادة الفحص')}
              variant="secondary"
              size="sm"
              leftIcon="refresh"
              disabled={loading || busy}
              onPress={() => void loadPreflight(registers)}
            />
            <AppButton
              title={tx('تأكيد الترقية')}
              size="sm"
              leftIcon="check-circle"
              disabled={!ready || loading || busy}
              onPress={() => setConfirmOpen(true)}
            />
          </View>
        ),
      }}
    >
      {loading && !preview ? <AppLoadingState /> : null}
      {error && !preview ? <AppErrorState message={error} onRetry={() => void loadPreflight(registers)} /> : null}

      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        {alreadyUpgraded ? (
          <MadarSurface style={{ gap: spacing.md }}>
            <AppBanner
              tone="info"
              message={tx('تمت ترقية هذا الفرع مسبقاً إلى وضع تعدد أجهزة الكاشير والأدراج النقدية.')}
            />
            <View style={{ alignSelf: 'flex-start' }}>
              <AppButton
                title={tx('الانتقال لإدارة أجهزة الكاشير')}
                onPress={() => navigation.replace('BranchRegisters', { id: branchId, name: route.params.name })}
              />
            </View>
          </MadarSurface>
        ) : (
          <>
            {preview?.current_state ? (
              <MadarSection title={tx('الحالة الحالية للفرع')}>
                <MadarSurface>
                  <View style={styles.stateGrid}>
                    {Object.entries(preview.current_state).map(([key, value]) => {
                      const isBalance = key === 'vault_balance' && value != null && Number.isFinite(Number(value));
                      return (
                        <View
                          key={key}
                          style={[
                            styles.stateTile,
                            isWide ? styles.stateTileWide : styles.stateTileFull,
                            { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                          ]}
                        >
                          <Text style={[styles.stateTileLabel, { color: c.textMuted }]} numberOfLines={1}>
                            {STATE_FIELD_LABELS_AR[key] ?? key}
                          </Text>
                          {isBalance ? (
                            <View style={{ alignSelf: 'flex-start' }}>
                              <FinancialValue amount={Number(value)} currency="ج.م" level="inline" />
                            </View>
                          ) : (
                            <Text style={[styles.stateTileValue, { color: c.text }]} numberOfLines={1}>
                              {formatStateValue(key, value)}
                            </Text>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </MadarSurface>
              </MadarSection>
            ) : null}

            <MadarSection title={tx('خطة الأجهزة والأدراج')}>
              <MadarSurface style={{ gap: spacing.md }}>
                {registers.map((row, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.planBox,
                      { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                    ]}
                  >
                    <Text style={[styles.planBoxTitle, { color: c.text }]}>
                      {`${tx('جهاز')} \u2066#${idx + 1}\u2069`}
                    </Text>
                    <View style={isWide ? styles.threeCol : styles.stackCol}>
                      <View style={isWide ? { flex: 0.7, minWidth: 110 } : undefined}>
                        <AppInput
                          label={tx('الكود')}
                          required
                          value={row.code}
                          onChangeText={(v) => updateRow(idx, 'code', v)}
                        />
                      </View>
                      <View style={isWide ? styles.col : undefined}>
                        <AppInput
                          label={tx('اسم الجهاز')}
                          required
                          value={row.name}
                          onChangeText={(v) => updateRow(idx, 'name', v)}
                        />
                      </View>
                      <View style={isWide ? styles.col : undefined}>
                        <AppInput
                          label={tx('اسم الدرج النقدي')}
                          required
                          value={row.drawer_name}
                          onChangeText={(v) => updateRow(idx, 'drawer_name', v)}
                        />
                      </View>
                    </View>
                  </View>
                ))}
                {!validPlan ? (
                  <AppBanner tone="danger" message={tx('أكمل الكود واسم الجهاز واسم الدرج النقدي لكل صف.')} />
                ) : null}
                <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                  <AppButton
                    title={tx('إضافة جهاز كاشير')}
                    variant="secondary"
                    size="sm"
                    leftIcon="add"
                    onPress={() => {
                      const n = registers.length + 1;
                      setRegisters((prev) => [
                        ...prev,
                        { code: `R${n}`, name: `جهاز كاشير ${n}`, drawer_name: `درج كاشير ${n}` },
                      ]);
                    }}
                  />
                  {registers.length > 1 ? (
                    <AppButton
                      title={tx('إزالة آخر جهاز')}
                      variant="dangerGhost"
                      size="sm"
                      onPress={() => setRegisters((prev) => prev.slice(0, -1))}
                    />
                  ) : null}
                </View>
              </MadarSurface>
            </MadarSection>

            {groups.length > 0 ? (
              <MadarSection title={tx('مجموعات الجاهزية التشغيلية')}>
                <MadarSurface padded={false}>
                  {groups.map((group, gIdx) => {
                    const tone =
                      group.state === 'READY' ? 'success' : group.state === 'ACTION_REQUIRED' ? 'warning' : 'danger';
                    const hasCta = canShowVaultAdoptCta(group) || (group.key === 'vault' && group.reclassifiable);
                    return (
                      <View
                        key={group.key}
                        style={{
                          paddingHorizontal: spacing.lg,
                          paddingVertical: spacing.md,
                          gap: spacing.sm,
                          borderBottomWidth: gIdx < groups.length - 1 ? 1 : 0,
                          borderBottomColor: c.borderSubtle,
                        }}
                      >
                        <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
                          <Text style={{ ...textStart, color: c.text, fontFamily: fonts.bold, fontSize: typography.body }}>
                            {GROUP_TITLES_AR[group.key] ?? group.key}
                          </Text>
                          <AppBadge label={GROUP_STATE_LABELS_AR[group.state] ?? group.state} tone={tone} dot />
                        </View>
                        {hasCta ? (
                          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                            {canShowVaultAdoptCta(group) ? (
                              <AppButton
                                title={tx('اعتماد الخزينة الحالية للترقية')}
                                size="sm"
                                loading={busy}
                                onPress={() => setAdoptConfirmOpen(true)}
                              />
                            ) : null}
                            {group.key === 'vault' && group.reclassifiable ? (
                              <AppButton
                                title={tx('إعادة تصنيف ربط الخزينة الفارغة')}
                                size="sm"
                                variant="secondary"
                                loading={busy}
                                onPress={() => void handleReclassifyVault()}
                              />
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </MadarSurface>
              </MadarSection>
            ) : null}

            {!groups.length && (guidance?.action || preview?.vault_adoption?.can_adopt) ? (
              <MadarSection title={tx('إجراء مطلوب للخزينة السابقة')}>
                <MadarSurface style={{ gap: spacing.sm }}>
                  <AppBanner
                    tone="warning"
                    message={guidance?.reason || guidance?.action || tx('تتطلب الخزينة الحالية اعتماد الربط المالي قبل الترقية.')}
                  />
                  <View style={{ alignSelf: 'flex-start' }}>
                    <AppButton
                      title={tx('اعتماد الخزينة وإصلاح الربط')}
                      loading={busy}
                      onPress={() => setAdoptConfirmOpen(true)}
                    />
                  </View>
                </MadarSurface>
              </MadarSection>
            ) : null}

            {preview?.historical_guarantee ? (
              <MadarSection title={tx('ضمان السجلات التاريخية')}>
                <MadarSurface>
                  <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.md }}>
                    <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, flex: 1 }}>
                      <AppIcon name="shield" size={20} color={c.success} weight="duotone" />
                      <Text style={{ ...textStart, color: c.text, flex: 1, fontSize: typography.small }}>
                        {tx('جميع الورديات والفواتير والحركات السابقة تبقى محفوظة دون إعادة احتساب')}
                      </Text>
                    </View>
                    <AppBadge
                      label={
                        preview.historical_guarantee.historical_records_preserved === false
                          ? tx('يتطلب مراجعة')
                          : tx('محفوظة بالكامل')
                      }
                      tone={preview.historical_guarantee.historical_records_preserved === false ? 'danger' : 'success'}
                      dot
                    />
                  </View>
                </MadarSurface>
              </MadarSection>
            ) : null}

            {preview?.readiness?.checks?.length ? (
              <MadarSection title={tx('فحوصات الجاهزية التفصيلية')}>
                <MadarSurface padded={false}>
                  {preview.readiness.checks.map((chk, idx) => {
                    const iconName =
                      chk.status === 'PASS' ? 'check-circle' : chk.status === 'WARNING' ? 'warning-amber' : 'error-outline';
                    const iconColor =
                      chk.status === 'PASS' ? c.success : chk.status === 'WARNING' ? c.warning : c.danger;
                    return (
                      <EntityRow
                        key={`${String(chk.code ?? 'chk')}-${idx}`}
                        fallback={<AppIcon name={iconName} size={18} color={iconColor} weight="duotone" />}
                        primary={readinessCheckLabel(chk.code)}
                        secondary={chk.message ?? undefined}
                        badgeLabel={readinessStatusLabel(chk.status)}
                        badgeTone={chk.status === 'PASS' ? 'success' : chk.status === 'WARNING' ? 'warning' : 'danger'}
                        showDivider={idx < (preview.readiness.checks?.length ?? 0) - 1}
                      />
                    );
                  })}
                </MadarSurface>
              </MadarSection>
            ) : null}
          </>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={adoptConfirmOpen}
        title={tx('اعتماد الخزينة الحالية')}
        message={`${tx('سيتم ربط الخزينة')} (${String(vaultPreview.vault_name ?? preview?.current_state?.vault_name ?? '—')}) ${tx('برصيدها الحالي')} (${money(Number(vaultPreview.legacy_calculated_balance ?? preview?.current_state?.vault_balance ?? 0))}) ${tx('دون المساس بالسجلات التاريخية أو إنشاء إيرادات وهمية.')}`}
        confirmLabel={tx('تأكيد الاعتماد')}
        loading={busy}
        onConfirm={() => void handleAdoptLegacyVault()}
        onCancel={() => setAdoptConfirmOpen(false)}
      />

      <ConfirmDialog
        visible={confirmOpen}
        title={tx('تأكيد ترقية الفرع')}
        message={tx('سيتم إنشاء الأجهزة والأدراج المحددة وتحويل الفرع لوضع تعدد أجهزة الكاشير.')}
        confirmLabel={tx('ترقية الآن')}
        loading={busy}
        onConfirm={() => void handleConfirmUpgrade()}
        onCancel={() => setConfirmOpen(false)}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  stateGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  stateTile: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: 4,
  },
  stateTileWide: {
    width: '32%',
    minWidth: 180,
    flexGrow: 1,
  },
  stateTileFull: {
    width: '100%',
  },
  stateTileLabel: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  stateTileValue: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.bold,
  },
  planBox: {
    padding: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: spacing.sm + 2,
  },
  planBoxTitle: {
    ...textStart,
    fontSize: typography.controlLabel,
    fontFamily: fonts.bold,
  },
  threeCol: {
    ...flexRow,
    gap: spacing.md,
  },
  stackCol: {
    gap: spacing.md,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
});
