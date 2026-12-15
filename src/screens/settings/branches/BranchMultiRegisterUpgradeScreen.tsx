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
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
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

const CHECK_LABELS: Record<string, { ar: string; en: string }> = {
  feature_enabled: { ar: 'تفعيل الباقة لنظام نقاط البيع المستقلة', en: 'Multi-register plan feature enabled' },
  no_open_shift: { ar: 'عدم وجود وردية مفتوحة حالياً', en: 'No open branch shift' },
  no_open_sessions: { ar: 'عدم وجود جلسات كاشير مفتوحة', en: 'No open cashier sessions' },
  legacy_vault_financial_account_invalid: { ar: 'تصنيف خزنة الفرع في النظام المالي', en: 'Branch vault financial account classification' },
  active_registers: { ar: 'خطة نقاط البيع والأدراج الجديدة', en: 'New registers & drawers plan' },
  migrations_current: { ar: 'تحديث قاعدة بيانات الفرع', en: 'Branch database schema up to date' },
  session_owned_offline_failed: { ar: 'عدم وجود عمليات غير متزامنة متعثرة', en: 'No failed offline sync records' },
  session_owned_offline_pending: { ar: 'مزامنة كافة الطلبات المعلقة', en: 'All pending offline orders synced' },
  permissions_ready: { ar: 'جاهزية صلاحيات المستخدمين', en: 'User permissions ready' },
  no_pending_offline_cash: { ar: 'عدم وجود نقدية معلقة غير متزامنة', en: 'No pending unsynced offline cash' },
  no_unresolved_reconciliation: { ar: 'سلامة التسويات المالية', en: 'Financial reconciliations clean' },
  attribution_audit_clean: { ar: 'سلامة ربط الحركات بالفرع', en: 'Branch attribution audit clean' },
  register_configuration: { ar: 'صحة إعدادات نقاط البيع والأدراج', en: 'Register & drawer configuration valid' },
};

function translateCheckLabel(key: string, isEn = false): string {
  const entry = CHECK_LABELS[key];
  if (entry) return isEn ? entry.en : entry.ar;
  return key.replace(/_/g, ' ');
}

export function BranchMultiRegisterUpgradeScreen({ route, navigation }: Props) {
  const { branchId, branchName } = route.params;
  const toast = useToast();
  const { t, isEn } = useBranchSettingsLocale();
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
      if (typeof b === 'string') return translateCheckLabel(b, isEn);
      if (b && typeof b === 'object') {
        const rec = b as Record<string, unknown>;
        const code = typeof rec.code === 'string' ? rec.code : '';
        if (code && CHECK_LABELS[code]) return translateCheckLabel(code, isEn);
        const label = rec.title ?? rec.message ?? rec.detail ?? rec.code;
        if (label != null && String(label).trim() !== '') return String(label);
      }
      return t('يوجد عائق يحتاج إلى مراجعة قبل التفعيل', 'A blocker must be resolved before activation');
    });
  }, [isEn, readinessObj.blockers, t]);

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
      title={t('تفعيل نقاط البيع المستقلة', 'Enable Independent POS Registers')}
      subtitle={branchName ?? ''}
      onBack={navigation.goBack}
    >
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        {!allowed ? (
          <SettingsStatusBanner
            title={t('لا تملك الصلاحية', 'Permission required')}
            message={t(
              'يتطلب هذا الإجراء صلاحية إدارة الفروع أو نقاط البيع وتفعيل ميزة تعدد نقاط البيع في الباقة.',
              'This action requires branch/register management permissions and the multi-register plan feature.',
            )}
            tone="danger"
          />
        ) : null}

        <SettingsStatusBanner
          title={t('ما الذي يتغير عند التفعيل؟', 'What changes on activation?')}
          message={t(
            'يحصل كل كاشير على درج نقدي وجلسة مستقلة دون التأثير على الفواتير أو الأرصدة التاريخية. تُحفظ خزينة الفرع الرئيسية للمصروفات والمشتريات ولا تتأثر. لا يمكن بدء التفعيل أثناء وجود وردية مفتوحة أو طلبات معلقة غير متزامنة.',
            'Each cashier gets an independent cash drawer and session without affecting historical invoices or balances. The main branch vault remains intact for expenses and purchases. Cannot activate while a shift or unsynced offline orders are open.',
          )}
          tone="info"
        />

        {error ? (
          <SettingsStatusBanner title={t('تعذر إتمام الإجراء', 'Action failed')} message={error} tone="danger" />
        ) : null}

        {isAlreadyUpgraded ? (
          <SettingsStatusBanner
            title={t('الفرع يعمل بالفعل بنظام نقاط البيع المستقلة', 'Already using independent POS registers')}
            message={t(
              'تم استكمال الترقية لهذا الفرع مسبقاً. يمكنك إدارة نقاط البيع والأدراج من شاشة نقاط البيع.',
              'This branch has already been upgraded. Manage registers and drawers from the POS Registers screen.',
            )}
            tone="success"
            actionLabel={t('إدارة نقاط البيع', 'Manage Registers')}
            onAction={() => navigation.navigate('BranchRegisters', { branchId, branchName })}
          />
        ) : null}

        <SettingsSection
          title={t('1. تحديد نقاط البيع والأدراج الجديدة', '1. Define New Registers & Drawers')}
          description={t('أدخل رمز واسم كل نقطة بيع واسم الدرج النقدي المخصص لها', 'Enter a code, name, and dedicated cash drawer name for each register')}
          icon="point-of-sale"
          badge={t(`${rows.length} نقطة`, `${rows.length} registers`)}
          badgeTone="accent"
        >
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            {rows.map((row, index) => (
              <View key={`reg-${index}`} style={{ gap: spacing.xs }}>
                <AppInput
                  label={t(`رمز نقطة البيع ${index + 1}`, `Register ${index + 1} Code`)}
                  value={row.code}
                  onChangeText={(v) => updateRow(index, 'code', v)}
                  placeholder={`R${index + 1}`}
                />
                <AppInput
                  label={t(`اسم نقطة البيع ${index + 1}`, `Register ${index + 1} Name`)}
                  value={row.name}
                  onChangeText={(v) => updateRow(index, 'name', v)}
                />
                <AppInput
                  label={t(`اسم الدرج النقدي ${index + 1}`, `Cash Drawer ${index + 1} Name`)}
                  value={row.drawer_name}
                  onChangeText={(v) => updateRow(index, 'drawer_name', v)}
                />
                {rows.length > 1 ? (
                  <AppButton
                    title={t('إزالة هذه النقطة', 'Remove register')}
                    variant="outline"
                    onPress={() => removeRegisterRow(index)}
                  />
                ) : null}
              </View>
            ))}
            <AppButton
              title={t('+ إضافة نقطة بيع أخرى', '+ Add another register')}
              variant="secondary"
              onPress={addRegisterRow}
              disabled={!allowed || busy}
            />
          </View>
        </SettingsSection>

        <SettingsSection
          title={t('2. التحقق من جاهزية الفرع', '2. Check Branch Readiness')}
          description={t(
            'يفحص النظام الورديات المفتوحة، الطلبات المعلقة، وسلامة خزينة الفرع قبل التفعيل',
            'Checks for open shifts, pending offline orders, and branch vault integrity before activation',
          )}
          icon="verified-user"
          badge={preview ? (isReady ? t('جاهز للتفعيل', 'Ready') : t('يحتاج مراجعة', 'Needs attention')) : t('لم يُفحص بعد', 'Not checked')}
          badgeTone={preview ? (isReady ? 'success' : 'warning') : 'neutral'}
        >
          <View style={{ padding: spacing.md, gap: spacing.sm }}>
            <AppButton
              title={preview ? t('إعادة فحص الجاهزية', 'Re-check Readiness') : t('فحص جاهزية الفرع الآن', 'Check Branch Readiness Now')}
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
                label={translateCheckLabel(key, isEn)}
                value={passed ? t('جاهز ✓', 'Ready ✓') : t('يحتاج معالجة', 'Needs action')}
                tone={passed ? 'success' : 'warning'}
                showDivider={idx < checkEntries.length - 1}
              />
            );
          })}
        </SettingsSection>

        {blockers.length > 0 ? (
          <SettingsStatusBanner
            title={t('عوائق تمنع التفعيل حالياً', 'Blockers Preventing Activation')}
            message={blockers.map((b) => `• ${b}`).join('\n')}
            tone="danger"
          />
        ) : null}

        {preview && (canAdoptVault || needsReclassify) ? (
          <SettingsSection
            title={t('إجراء مطلوب لخزينة الفرع', 'Branch Vault Action Required')}
            description={t(
              'تأكيد ربط خزينة الفرع بالنظام المالي مع الحفاظ على الرصيد والسجل التاريخي',
              'Link the branch vault to the financial ledger while preserving historical balance and entries',
            )}
            icon="account-balance"
          >
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              {canAdoptVault ? (
                <AppButton
                  title={t('ربط خزينة الفرع بالنظام المالي', 'Link Branch Vault to Financial System')}
                  variant="secondary"
                  loading={busy}
                  disabled={!allowed || busy}
                  onPress={() => setConfirmAdopt(true)}
                />
              ) : null}
              {needsReclassify && vaultId ? (
                <AppButton
                  title={t('تصحيح تصنيف خزينة الفرع', 'Fix Branch Vault Classification')}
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
              title={t('تأكيد وتفعيل نقاط البيع المستقلة', 'Confirm & Enable Independent Registers')}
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
        title={t('تأكيد تفعيل نقاط البيع المستقلة', 'Confirm Independent Registers Activation')}
        message={t(
          'سيتم إنشاء نقاط البيع والأدراج النقدية المحددة لهذا الفرع والاحتفاظ بالخزينة الرئيسية والسجل التاريخي. هل تريد المتابعة؟',
          'This creates the configured POS registers and drawers for this branch while preserving the main vault and historical ledger. Continue?',
        )}
        confirmLabel={t('تفعيل الآن', 'Enable Now')}
        onConfirm={() => void runUpgrade()}
        onCancel={() => setConfirmUpgrade(false)}
      />
      <ConfirmDialog
        visible={confirmAdopt}
        title={t('ربط خزينة الفرع بالنظام المالي', 'Link Branch Vault to Financial System')}
        message={t(
          'سيتم ربط خزينة الفرع الحالية بالنظام المالي مع الحفاظ على رصيدها وحركاتها السابقة.',
          'Links the existing branch vault to the financial system while keeping its balance and past transactions.',
        )}
        confirmLabel={t('ربط الخزينة', 'Link Vault')}
        onConfirm={() => void runAdoptVault()}
        onCancel={() => setConfirmAdopt(false)}
      />
      <ConfirmDialog
        visible={confirmReclassify}
        title={t('تصحيح تصنيف خزينة الفرع', 'Fix Branch Vault Classification')}
        message={t(
          'سيتم تصحيح تصنيف الخزينة الفارغة كخزينة فرع رئيسية دون إنشاء أي حركة مالية.',
          'Reclassifies the empty vault as a main branch vault without creating any financial movement.',
        )}
        confirmLabel={t('تصحيح التصنيف', 'Reclassify')}
        onConfirm={() => void runReclassifyVault()}
        onCancel={() => setConfirmReclassify(false)}
      />
    </AppScreen>
  );
}
