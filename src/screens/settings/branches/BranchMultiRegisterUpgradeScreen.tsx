import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppInput, AppText as Text } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import {
  branchesManageAPI,
  type BranchRegisterPlanRow,
} from '@/api/branchesManage';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { usePermissions } from '@/hooks/usePermissions';
import { spacing } from '@/constants/spacing';
import { textStart } from '@/constants/layout';

type Props = {
  route: { params: { branchId: string; branchName?: string } };
  navigation: { goBack: () => void; navigate: (name: string, params?: Record<string, unknown>) => void };
};

function defaultPlan(): BranchRegisterPlanRow[] {
  return [
    { code: 'R1', name: 'نقطة بيع 1', drawer_name: 'درج 1' },
    { code: 'R2', name: 'نقطة بيع 2', drawer_name: 'درج 2' },
  ];
}

/** Mobile parity for web `/branches/:id/multi-register-upgrade` (plan + preflight + confirm upgrade). */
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

  const vaultId = useMemo(() => {
    if (!preview) return null;
    const current = preview.current_state as Record<string, unknown> | undefined;
    const adoption = preview.vault_adoption as Record<string, unknown> | undefined;
    const adoptionPreview = adoption?.preview as Record<string, unknown> | undefined;
    const id = current?.vault_id ?? adoptionPreview?.vault_id ?? preview.vault_id;
    return id != null && String(id).trim() ? String(id) : null;
  }, [preview]);

  const readinessText = useMemo(() => {
    if (!preview) return null;
    const readiness = (preview.readiness ?? preview) as Record<string, unknown>;
    return JSON.stringify(readiness, null, 2).slice(0, 4000);
  }, [preview]);

  const updateRow = (index: number, key: keyof BranchRegisterPlanRow, value: string) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  };

  const runPreflight = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await branchesManageAPI.getMultiRegisterUpgradePreview(branchId, rows);
      setPreview((extractData<Record<string, unknown>>(res) as Record<string, unknown>) ?? (res as unknown as Record<string, unknown>));
      toast.success('تم تحميل فحص الجاهزية');
    } catch (err) {
      setError(normalizeApiError(err).message);
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const trimmedPlan = () =>
    rows.map((row) => ({
      code: row.code.trim(),
      name: row.name.trim(),
      drawer_name: row.drawer_name.trim(),
    }));

  const runUpgrade = async () => {
    setBusy(true);
    setError(null);
    try {
      await branchesManageAPI.upgradeToMultiRegister(branchId, {
        registers: trimmedPlan(),
        confirm: true,
      });
      toast.success('تمت ترقية الفرع إلى وضع الأدراج المتعددة');
      navigation.navigate('BranchRegisters', { branchId, branchName });
    } catch (err) {
      setError(normalizeApiError(err).message);
      toast.error(normalizeApiError(err).message);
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
      toast.success('تم اعتماد الخزينة القديمة للترقية');
    } catch (err) {
      setError(normalizeApiError(err).message);
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setConfirmAdopt(false);
    }
  };

  const runReclassifyVault = async () => {
    if (!vaultId) {
      setError('لا يوجد معرف خزينة لإعادة التصنيف');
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
      toast.success('تمت إعادة تصنيف الخزينة الفارغة');
    } catch (err) {
      setError(normalizeApiError(err).message);
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setConfirmReclassify(false);
    }
  };

  return (
    <ListScreenLayout
      title="ترقية الأدراج المتعددة"
      subtitle={branchName ? `فرع: ${branchName}` : `فرع ${branchId}`}
      onBack={navigation.goBack}
    >
      <View style={{ gap: spacing.md, paddingBottom: spacing.xxl }}>
        {!allowed ? (
          <AppBanner
            tone="danger"
            message="يتطلب ميزة multi_register وصلاحية configure_pos_registers أو manage_branches."
          />
        ) : null}
        <AppBanner
          tone="warning"
          message="عملية مالية/تشغيلية حسّاسة. نفّذ فحص الجاهزية أولاً قبل أي اعتماد خزينة أو ترقية."
        />
        {error ? <AppBanner tone="danger" message={error} /> : null}

        {rows.map((row, index) => (
          <MadarSurface key={`reg-${index}`}>
            <Text style={textStart}>{`سجل ${index + 1}`}</Text>
            <AppInput label="الرمز" value={row.code} onChangeText={(v) => updateRow(index, 'code', v)} />
            <AppInput label="الاسم" value={row.name} onChangeText={(v) => updateRow(index, 'name', v)} />
            <AppInput label="الدرج" value={row.drawer_name} onChangeText={(v) => updateRow(index, 'drawer_name', v)} />
          </MadarSurface>
        ))}

        <AppButton title="فحص الجاهزية (preflight)" onPress={() => void runPreflight()} loading={busy} disabled={!allowed} />
        <AppButton
          title="اعتماد الخزينة القديمة"
          variant="secondary"
          disabled={!allowed || busy || !preview}
          onPress={() => setConfirmAdopt(true)}
        />
        <AppButton
          title="إعادة تصنيف خزينة فارغة"
          variant="outline"
          disabled={!allowed || busy || !vaultId}
          onPress={() => setConfirmReclassify(true)}
        />
        <AppButton
          title="تنفيذ الترقية"
          variant="danger"
          onPress={() => setConfirmUpgrade(true)}
          disabled={!allowed || busy}
        />
        <AppButton
          title="الانتقال لقطع التفعيل (cutover)"
          variant="secondary"
          disabled={!allowed}
          onPress={() => navigation.navigate('BranchMultiRegisterCutover', { branchId, branchName })}
        />

        {readinessText ? (
          <MadarSurface>
            <Text style={textStart}>نتيجة الفحص (خام من الخادم):</Text>
            <Text style={{ ...textStart, fontSize: 12 }}>{readinessText}</Text>
          </MadarSurface>
        ) : null}
      </View>

      <ConfirmDialog
        visible={confirmUpgrade}
        title="تأكيد الترقية"
        message="سيتم تحويل الفرع إلى multi_register وإنشاء نقاط البيع حسب الخطة. هل تريد المتابعة؟"
        confirmLabel="ترقية"
        onConfirm={() => void runUpgrade()}
        onCancel={() => setConfirmUpgrade(false)}
      />
      <ConfirmDialog
        visible={confirmAdopt}
        title="اعتماد الخزينة"
        message="اعتماد الخزينة القديمة/المتوافقة ضمن مسار الترقية؟"
        confirmLabel="اعتماد"
        onConfirm={() => void runAdoptVault()}
        onCancel={() => setConfirmAdopt(false)}
      />
      <ConfirmDialog
        visible={confirmReclassify}
        title="إعادة تصنيف الخزينة"
        message={`إعادة تصنيف الخزينة الفارغة ${vaultId ?? ''}؟`}
        confirmLabel="إعادة تصنيف"
        onConfirm={() => void runReclassifyVault()}
        onCancel={() => setConfirmReclassify(false)}
      />
    </ListScreenLayout>
  );
}
