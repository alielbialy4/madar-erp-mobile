import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppScreen } from '@/components/layout';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppInput } from '@/components/ui';
import {
  SettingsSection,
  SettingsStatusBanner,
  SettingsValueRow,
} from '@/components/settings/SettingsPrimitives';
import {
  branchesManageAPI,
  type BranchRegisterPlanRow,
} from '@/api/branchesManage';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { usePermissions } from '@/hooks/usePermissions';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';

type Props = {
  route: { params: { branchId: string; branchName?: string } };
  navigation: { goBack: () => void; navigate: (name: string, params?: Record<string, unknown>) => void };
};

function defaultPlan(): BranchRegisterPlanRow[] {
  return [
    { code: 'R1', name: 'نقطة بيع 1', drawer_name: 'درج نقطة بيع 1' },
    { code: 'R2', name: 'نقطة بيع 2', drawer_name: 'درج نقطة بيع 2' },
  ];
}

const CHECK_LABELS: Record<string, string> = {
  feature_enabled: 'تفعيل الباقة لنظام نقاط البيع المستقلة',
  no_open_shift: 'عدم وجود وردية مفتوحة حالياً',
  no_open_sessions: 'عدم وجود جلسات كاشير مفتوحة',
  legacy_vault_financial_account_invalid: 'تصنيف خزنة الفرع في النظام المالي',
  active_registers: 'خطة نقاط البيع والأدراج الجديدة',
  migrations_current: 'تحديث قاعدة بيانات الفرع',
  session_owned_offline_failed: 'عدم وجود عمليات غير متزامنة متعثرة',
  session_owned_offline_pending: 'مزامنة كافة الطلبات المعلقة',
  permissions_ready: 'جاهزية صلاحيات المستخدمين',
  no_pending_offline_cash: 'عدم وجود نقدية معلقة غير متزامنة',
  no_unresolved_reconciliation: 'سلامة التسويات المالية',
  attribution_audit_clean: 'سلامة ربط الحركات بالفرع',
  register_configuration: 'صحة إعدادات نقاط البيع والأدراج',
};

function translateCheckLabel(key: string): string {
  return CHECK_LABELS[key] ?? key.replace(/_/g, ' ');
}

export function BranchMultiRegisterUpgradeScreen({ route, navigation }: Props) {
  const { branchId, branchName } = route.params;
  const toast = useToast();
  const { can, hasFeature } = usePermissions();
  const allowed =
    hasFeature('multi_register') &&
    (can('configure_pos_registers') || can('access_admin_routes') || can('manage_branches'));

  const [rows, setRows] = useState<BranchRegisterPlanRow[]>(defaultPlan());
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmUpgrade, setConfirmUpgrade] = useState(false);
  const [confirmAdopt, setConfirmAdopt] = useState(false);
  const [confirmReclassify, setConfirmReclassify] = useState(false);

  const currentState = (preview?.current_state ?? {}) as Record<string, unknown>;
  const readinessObj = (preview?.readiness ?? preview ?? {}) as Record<string, unknown>;
  const vaultAdoption = (preview?.vault_adoption ?? {}) as Record<string, unknown>;
  const adoptionPreview = (vaultAdoption.preview ?? {}) as Record<string, unknown>;

  const vaultId = useMemo(() => {
    const id = currentState.vault_id ?? adoptionPreview.vault_id ?? preview?.vault_id;
    return id != null && String(id).trim() ? String(id) : null;
  }, [adoptionPreview.vault_id, currentState.vault_id, preview?.vault_id]);

  const isAlreadyUpgraded = String(currentState.mode ?? '') === 'multi_register';
  const isReady = Boolean(readinessObj.ready);

  const blockers = useMemo(() => {
    const list = readinessObj.blockers;
    if (!Array.isArray(list)) return [];
    return list.map((b) => {
      if (typeof b === 'string') return translateCheckLabel(b);
      if (b && typeof b === 'object') {
        const rec = b as Record<string, unknown>;
        const code = typeof rec.code === 'string' ? rec.code : '';
        if (code && CHECK_LABELS[code]) return CHECK_LABELS[code];
        const label = rec.title ?? rec.message ?? rec.detail ?? rec.code;
        if (label != null && String(label).trim() !== '') return String(label);
      }
      return 'يوجد عائق يحتاج إلى مراجعة قبل التفعيل';
    });
  }, [readinessObj.blockers]);

  const checkEntries = useMemo(() => {
    const checks = readinessObj.checks;
    if (!checks || typeof checks !== 'object' || Array.isArray(checks)) return [];
    return Object.entries(checks as Record<string, unknown>).filter(([key]) =>
      !['frontend_version', 'mobile_version', 'offline_schema'].includes(key),
    );
  }, [readinessObj.checks]);

  const canAdoptVault = Boolean(vaultAdoption.adoptable);
  const needsReclassify = String(adoptionPreview.classification ?? vaultAdoption.classification ?? '') === 'LINK_CONFLICT';

  const updateRow = (index: number, key: keyof BranchRegisterPlanRow, value: string) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  };

  const addRegisterRow = () => {
    const nextNum = rows.length + 1;
    setRows((prev) => [
      ...prev,
      { code: `R${nextNum}`, name: `نقطة بيع ${nextNum}`, drawer_name: `درج نقطة بيع ${nextNum}` },
    ]);
  };

  const removeRegisterRow = (index: number) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const trimmedPlan = () =>
    rows.map((row) => ({
      code: row.code.trim(),
      name: row.name.trim(),
      drawer_name: row.drawer_name.trim(),
    }));

  const runReadinessCheck = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await branchesManageAPI.getMultiRegisterUpgradePreview(branchId, trimmedPlan());
      setPreview(
        extractData<Record<string, unknown>>(res) ?? (res as unknown as Record<string, unknown>),
      );
      toast.success('تم فحص جاهزية الفرع');
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const runUpgrade = async () => {
    setBusy(true);
    setError(null);
    try {
      await branchesManageAPI.upgradeToMultiRegister(branchId, {
        registers: trimmedPlan(),
        confirm: true,
      });
      toast.success('تم تفعيل نقاط البيع المستقلة بنجاح');
      navigation.navigate('BranchRegisters', { branchId, branchName });
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
      setConfirmUpgrade(false);
    }
  };

  const runAdoptVault = async () => {
    setBusy(true);
    setError(null);
    try {
      const payload: { confirm: true; registers: BranchRegisterPlanRow[]; vault_id?: string } = {
        confirm: true,
        registers: trimmedPlan(),
      };
      if (vaultId) payload.vault_id = vaultId;
      const res = await branchesManageAPI.adoptLegacyVaultForUpgrade(branchId, payload);
      const data = extractData<Record<string, unknown>>(res) ?? (res as unknown as Record<string, unknown>);
      const next = (data?.preflight as Record<string, unknown> | undefined) ?? data;
      if (next && typeof next === 'object') setPreview(next);
      toast.success('تم ربط خزينة الفرع بنجاح');
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
      setConfirmAdopt(false);
    }
  };

  const runReclassifyVault = async () => {
    if (!vaultId) {
      setError('تعذر تحديد خزينة الفرع لإعادة التصنيف');
      setConfirmReclassify(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await branchesManageAPI.reclassifyEmptyLegacyVaultForUpgrade(branchId, {
        confirm: true,
        vault_id: vaultId,
        registers: trimmedPlan(),
      });
      const data = extractData<Record<string, unknown>>(res) ?? (res as unknown as Record<string, unknown>);
      const next = (data?.preflight as Record<string, unknown> | undefined) ?? data;
      if (next && typeof next === 'object') setPreview(next);
      toast.success('تم تصحيح تصنيف خزينة الفرع بنجاح');
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
      setConfirmReclassify(false);
    }
  };

  return (
    <AppScreen
      title="تفعيل نقاط البيع المستقلة"
      subtitle={branchName ?? ''}
      onBack={navigation.goBack}
    >
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        {!allowed ? (
          <SettingsStatusBanner
            title="لا تملك الصلاحية"
            message="يتطلب هذا الإجراء صلاحية إدارة الفروع أو نقاط البيع وتفعيل ميزة تعدد نقاط البيع في الباقة."
            tone="danger"
          />
        ) : null}

        <SettingsStatusBanner
          title="ما الذي يتغير عند التفعيل؟"
          message="يحصل كل كاشير على درج نقدي وجلسة مستقلة دون التأثير على الفواتير أو الأرصدة التاريخية. تُحفظ خزينة الفرع الرئيسية للمصروفات والمشتريات ولا تتأثر. لا يمكن بدء التفعيل أثناء وجود وردية مفتوحة أو طلبات معلقة غير متزامنة."
          tone="info"
        />

        {error ? (
          <SettingsStatusBanner title="تعذر إتمام الإجراء" message={error} tone="danger" />
        ) : null}

        {isAlreadyUpgraded ? (
          <SettingsStatusBanner
            title="الفرع يعمل بالفعل بنظام نقاط البيع المستقلة"
            message="تم استكمال الترقية لهذا الفرع مسبقاً. يمكنك إدارة نقاط البيع والأدراج من شاشة نقاط البيع."
            tone="success"
            actionLabel="إدارة نقاط البيع"
            onAction={() => navigation.navigate('BranchRegisters', { branchId, branchName })}
          />
        ) : null}

        <SettingsSection
          title="1. تحديد نقاط البيع والأدراج الجديدة"
          description="أدخل رمز واسم كل نقطة بيع واسم الدرج النقدي المخصص لها"
          icon="point-of-sale"
          badge={`${rows.length} نقطة`}
          badgeTone="accent"
        >
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            {rows.map((row, index) => (
              <View key={`reg-${index}`} style={{ gap: spacing.xs }}>
                <AppInput
                  label={`رمز نقطة البيع ${index + 1}`}
                  value={row.code}
                  onChangeText={(v) => updateRow(index, 'code', v)}
                  placeholder={`R${index + 1}`}
                />
                <AppInput
                  label={`اسم نقطة البيع ${index + 1}`}
                  value={row.name}
                  onChangeText={(v) => updateRow(index, 'name', v)}
                />
                <AppInput
                  label={`اسم الدرج النقدي ${index + 1}`}
                  value={row.drawer_name}
                  onChangeText={(v) => updateRow(index, 'drawer_name', v)}
                />
                {rows.length > 1 ? (
                  <AppButton
                    title="إزالة هذه النقطة"
                    variant="outline"
                    onPress={() => removeRegisterRow(index)}
                  />
                ) : null}
              </View>
            ))}
            <AppButton
              title="+ إضافة نقطة بيع أخرى"
              variant="secondary"
              onPress={addRegisterRow}
              disabled={!allowed || busy}
            />
          </View>
        </SettingsSection>

        <SettingsSection
          title="2. التحقق من جاهزية الفرع"
          description="يفحص النظام الورديات المفتوحة، الطلبات المعلقة، وسلامة خزينة الفرع قبل التفعيل"
          icon="verified-user"
          badge={preview ? (isReady ? 'جاهز للتفعيل' : 'يحتاج مراجعة') : 'لم يُفحص بعد'}
          badgeTone={preview ? (isReady ? 'success' : 'warning') : 'neutral'}
        >
          <View style={{ padding: spacing.md, gap: spacing.sm }}>
            <AppButton
              title={preview ? 'إعادة فحص الجاهزية' : 'فحص جاهزية الفرع الآن'}
              variant="secondary"
              loading={busy}
              disabled={!allowed || busy}
              onPress={() => void runReadinessCheck()}
            />
          </View>

          {checkEntries.map(([key, val], idx) => {
            const passed = val === true || (typeof val === 'object' && val !== null && (val as { ok?: boolean }).ok === true);
            return (
              <SettingsValueRow
                key={key}
                label={translateCheckLabel(key)}
                value={passed ? 'جاهز ✓' : 'يحتاج معالجة'}
                tone={passed ? 'success' : 'warning'}
                showDivider={idx < checkEntries.length - 1}
              />
            );
          })}
        </SettingsSection>

        {blockers.length > 0 ? (
          <SettingsStatusBanner
            title="عوائق تمنع التفعيل حالياً"
            message={blockers.map((b) => `• ${b}`).join('\n')}
            tone="danger"
          />
        ) : null}

        {preview && (canAdoptVault || needsReclassify) ? (
          <SettingsSection
            title="إجراء مطلوب لخزينة الفرع"
            description="تأكيد ربط خزينة الفرع بالنظام المالي مع الحفاظ على الرصيد والسجل التاريخي"
            icon="account-balance"
          >
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              {canAdoptVault ? (
                <AppButton
                  title="ربط خزينة الفرع بالنظام المالي"
                  variant="secondary"
                  loading={busy}
                  disabled={!allowed || busy}
                  onPress={() => setConfirmAdopt(true)}
                />
              ) : null}
              {needsReclassify && vaultId ? (
                <AppButton
                  title="تصحيح تصنيف خزينة الفرع"
                  variant="secondary"
                  loading={busy}
                  disabled={!allowed || busy}
                  onPress={() => setConfirmReclassify(true)}
                />
              ) : null}
            </View>
          </SettingsSection>
        ) : null}

        {!isAlreadyUpgraded ? (
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="تأكيد وتفعيل نقاط البيع المستقلة"
              variant="primary"
              loading={busy}
              disabled={!allowed || busy || !preview || !isReady}
              onPress={() => setConfirmUpgrade(true)}
              style={{ flex: 1 }}
            />
          </View>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirmUpgrade}
        title="تأكيد تفعيل نقاط البيع المستقلة"
        message="سيتم إنشاء نقاط البيع والأدراج النقدية المحددة لهذا الفرع والاحتفاظ بالخزينة الرئيسية والسجل التاريخي. هل تريد المتابعة؟"
        confirmLabel="تفعيل الآن"
        onConfirm={() => void runUpgrade()}
        onCancel={() => setConfirmUpgrade(false)}
      />
      <ConfirmDialog
        visible={confirmAdopt}
        title="ربط خزينة الفرع بالنظام المالي"
        message="سيتم ربط خزينة الفرع الحالية بالنظام المالي مع الحفاظ على رصيدها وحركاتها السابقة."
        confirmLabel="ربط الخزينة"
        onConfirm={() => void runAdoptVault()}
        onCancel={() => setConfirmAdopt(false)}
      />
      <ConfirmDialog
        visible={confirmReclassify}
        title="تصحيح تصنيف خزينة الفرع"
        message="سيتم تصحيح تصنيف الخزينة الفارغة كخزينة فرع رئيسية دون إنشاء أي حركة مالية."
        confirmLabel="تصحيح التصنيف"
        onConfirm={() => void runReclassifyVault()}
        onCancel={() => setConfirmReclassify(false)}
      />
    </AppScreen>
  );
}
