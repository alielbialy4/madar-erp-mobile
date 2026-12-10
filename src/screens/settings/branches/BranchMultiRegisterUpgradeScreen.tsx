import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  branchesManageAPI,
  type BranchMultiRegisterUpgradePreview,
  type BranchRegisterPlanRow,
} from '@/api/branchesManage';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppInput } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useTu } from '@/i18n/useTu';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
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
};

function readinessCheckLabel(code: string): string {
  if (CHECK_LABELS_AR[code]) return CHECK_LABELS_AR[code];
  if (code.startsWith('register_drawer_')) {
    return `ربط الدرج النقدي للجهاز (${code.replace('register_drawer_', '')})`;
  }
  return code.replace(/_/g, ' ');
}

function readinessStatusLabel(status: string): string {
  if (status === 'PASS') return 'جاهز';
  if (status === 'WARNING') return 'تنبيه';
  if (status === 'BLOCKER') return 'عائق';
  return status;
}

const DEFAULT_PLAN: BranchRegisterPlanRow[] = [
  { code: 'R1', name: 'Register 1', drawer_name: 'Drawer 1' },
  { code: 'R2', name: 'Register 2', drawer_name: 'Drawer 2' },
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
  const branchId = String(route.params.id);

  const [registers, setRegisters] = useState<BranchRegisterPlanRow[]>(DEFAULT_PLAN);
  const [preview, setPreview] = useState<BranchMultiRegisterUpgradePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadPreflight = useCallback(async (plan: BranchRegisterPlanRow[] = registers) => {
    setLoading(true);
    setError(null);
    try {
      const res = await branchesManageAPI.getMultiRegisterUpgradePreview(branchId, plan);
      setPreview(extractData<BranchMultiRegisterUpgradePreview>(res) ?? null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId, registers]);

  useEffect(() => {
    void loadPreflight(DEFAULT_PLAN);
    // Initial preflight runs once on mount; re-runs on explicit Check Preflight click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  const updateRow = (idx: number, field: keyof BranchRegisterPlanRow, val: string) => {
    setRegisters((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  };

  const handleAdoptLegacyVault = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await branchesManageAPI.adoptLegacyVaultForUpgrade(branchId, {
        confirm: true,
        registers,
        vault_id: preview?.readiness.actionable_guidance?.vault_id,
      });
      const data = extractData<{ preflight?: BranchMultiRegisterUpgradePreview }>(res);
      if (data?.preflight) setPreview(data.preflight);
      else await loadPreflight(registers);
      toast.success(tx('تم اعتماد الخزينة وتحديث فحص الترقية'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmUpgrade = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await branchesManageAPI.upgradeToMultiRegister(branchId, {
        confirm: true,
        registers: registers.map((r) => ({
          code: r.code.trim(),
          name: r.name.trim(),
          drawer_name: r.drawer_name.trim(),
        })),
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

  const ready = Boolean(preview?.readiness?.ready);
  const guidance = preview?.readiness?.actionable_guidance;

  return (
    <ListScreenLayout
      title={tx('ترقية الفرع لتعدد الأجهزة')}
      subtitle={preview?.branch?.name ?? route.params.name ?? branchId}
      onBack={navigation.goBack}
      onRefresh={() => void loadPreflight(registers)}
      refreshing={loading}
      hero={{
        eyebrow: tx('معالج الترقية'),
        title: preview?.branch?.name ?? route.params.name ?? tx('ترقية أجهزة الفرع'),
        subtitle: ready ? tx('الفرع جاهز للترقية') : tx('أكمل متطلبات الجاهزية قبل الترقية'),
        compact: true,
        actions: (
          <View style={{ ...flexRow, gap: spacing.xs }}>
            <AppButton title={tx('إعادة الفحص')} variant="secondary" disabled={loading || busy} onPress={() => void loadPreflight(registers)} />
            <AppButton title={tx('تأكيد الترقية')} disabled={!ready || loading || busy} onPress={() => setConfirmOpen(true)} />
          </View>
        ),
      }}
    >
      {loading && !preview ? <AppLoadingState /> : null}
      {error && !preview ? <AppErrorState message={error} onRetry={() => void loadPreflight(registers)} /> : null}

      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
        <MadarSection title={tx('خطة الأجهزة والأدراج')}>
          <MadarSurface style={{ gap: spacing.md }}>
            {registers.map((row, idx) => (
              <View key={idx} style={{ gap: spacing.xs }}>
                <Text style={{ ...textStart, color: c.textMuted }}>{`${tx('جهاز')} #${idx + 1}`}</Text>
                <View style={{ ...flexRow, gap: spacing.xs }}>
                  <View style={{ flex: 1 }}>
                    <AppInput
                      label={tx('الكود')}
                      value={row.code}
                      onChangeText={(v) => updateRow(idx, 'code', v)}
                    />
                  </View>
                  <View style={{ flex: 2 }}>
                    <AppInput
                      label={tx('اسم الجهاز')}
                      value={row.name}
                      onChangeText={(v) => updateRow(idx, 'name', v)}
                    />
                  </View>
                </View>
                <AppInput
                  label={tx('اسم الدرج النقدي')}
                  value={row.drawer_name}
                  onChangeText={(v) => updateRow(idx, 'drawer_name', v)}
                />
              </View>
            ))}
            <View style={{ ...flexRow, gap: spacing.xs }}>
              <AppButton
                title={tx('+ إضافة جهاز')}
                variant="outline"
                style={{ flex: 1 }}
                onPress={() => {
                  const n = registers.length + 1;
                  setRegisters((prev) => [...prev, { code: `R${n}`, name: `Register ${n}`, drawer_name: `Drawer ${n}` }]);
                }}
              />
              {registers.length > 1 ? (
                <AppButton
                  title={tx('إزالة آخر جهاز')}
                  variant="ghost"
                  onPress={() => setRegisters((prev) => prev.slice(0, -1))}
                />
              ) : null}
            </View>
          </MadarSurface>
        </MadarSection>

        {guidance?.action ? (
          <MadarSection title={tx('إجراء مطلوب للخزينة السابقة')}>
            <MadarSurface style={{ gap: spacing.sm }}>
              <Text style={{ ...textStart, color: c.warning }}>{guidance.reason || guidance.action}</Text>
              <AppButton title={tx('اعتماد الخزينة وإصلاح الربط')} loading={busy} onPress={() => void handleAdoptLegacyVault()} />
            </MadarSurface>
          </MadarSection>
        ) : null}

        {preview?.readiness?.checks?.length ? (
          <MadarSection title={tx('فحوصات الجاهزية')}>
            <MadarSurface padded={false}>
              {preview.readiness.checks.map((chk, idx) => (
                <EntityRow
                  key={chk.code}
                  primary={readinessCheckLabel(chk.code)}
                  secondary={chk.message ?? undefined}
                  badgeLabel={readinessStatusLabel(chk.status)}
                  badgeTone={chk.status === 'PASS' ? 'success' : chk.status === 'WARNING' ? 'warning' : 'danger'}
                  showDivider={idx < (preview.readiness.checks?.length ?? 0) - 1}
                />
              ))}
            </MadarSurface>
          </MadarSection>
        ) : null}
      </ScrollView>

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
